import { existsSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { describe, expect, it } from 'vitest';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

import type { DatabaseClient } from '@/core/db/client';
import * as schema from '@/core/db/schema';
import { CatalogService, DrizzleCatalogRepository } from '@/modules/catalog';
import {
  DrizzlePurchaseRepository,
  DuplicateInvoiceError,
  PurchaseService,
} from '@/modules/purchases';
import {
  DrizzleImportRepository,
  DrizzleUnitOfWork,
  IngestionService,
  rowsToRecords,
  batchReadiness,
} from '@/modules/ingestion';

const url =
  process.env.DATABASE_URL ?? 'postgresql://auremar:auremar_dev_local@localhost:5433/auremar_dev';

class Rollback extends Error {}

const HEADERS = [
  'numero_factura', 'fecha', 'moneda', 'producto', 'cantidad', 'costo_unitario', 'destino',
  'barcode', 'impuesto_pct', 'linea', 'categoria_gasto', 'precio_venta_con_iva',
];
type Row = Partial<Record<(typeof HEADERS)[number], string>>;

function records(rows: Row[]) {
  return rowsToRecords([HEADERS, ...rows.map((row) => HEADERS.map((header) => row[header] ?? ''))]).records;
}

/** Ejecuta el escenario dentro de una transacción externa y la revierte siempre. */
async function inRolledBackTransaction(scenario: (db: DatabaseClient) => Promise<void>) {
  const client = postgres(url, { max: 1 });
  const database = drizzle(client, { schema });
  try {
    await database.transaction(async (tx) => {
      await scenario(tx as unknown as DatabaseClient);
      throw new Rollback();
    });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  } finally {
    await client.end();
  }
}

function buildService(db: DatabaseClient) {
  return new IngestionService({
    repository: new DrizzleImportRepository(db),
    catalog: new CatalogService(new DrizzleCatalogRepository(db)),
    unitOfWork: new DrizzleUnitOfWork(db),
    getUsdRate: async () => '510',
  });
}

const base = { fecha: '2026-11-05', moneda: 'CRC', destino: 'inventario' };
const uid = () => crypto.randomUUID().slice(0, 8).toUpperCase();

describe('Integración PostgreSQL: importación de compras por lotes', () => {
  it('stage → resolver → confirmar persiste compras, productos, gastos y trazabilidad', async () => {
    await inRolledBackTransaction(async (db) => {
      const tag = uid();
      const catalog = new CatalogService(new DrizzleCatalogRepository(db));
      const service = buildService(db);

      const existing = await catalog.createProduct({
        sku: `T-${tag}-A`, name: `Vela Prueba ${tag}`, categoryCode: 'HOME', priceMajor: '9000', barcode: '7501031311309',
      }).catch(async () => catalog.createProduct({
        sku: `T-${tag}-A`, name: `Vela Prueba ${tag}`, categoryCode: 'HOME', priceMajor: '9000',
      }));

      const staged = await service.stageBatch({
        sourceFilename: 'it.xlsx',
        fileSha256: `sha-${tag}`,
        records: records([
          { ...base, numero_factura: `IT-${tag}-1`, producto: `Vela Prueba ${tag}`, cantidad: '3', costo_unitario: '5000', impuesto_pct: '7' },
          { ...base, numero_factura: `IT-${tag}-1`, producto: 'Cajas', destino: 'gasto_operativo', categoria_gasto: 'empaque', cantidad: '10', costo_unitario: '200' },
          { ...base, numero_factura: `IT-${tag}-1`, producto: 'Chocolates', destino: 'personal', cantidad: '2', costo_unitario: '1500' },
          { ...base, numero_factura: `IT-${tag}-2`, producto: `Difusor Nuevo ${tag}`, cantidad: '4', costo_unitario: '3000', linea: 'HOME', precio_venta_con_iva: '9000' },
        ]),
      });
      if (!staged.ok) throw new Error(JSON.stringify(staged.rowErrors));

      // Lo leído de la BD conserva bigint, alertas y borradores.
      const reloaded = await service.getBatch(staged.batch.id);
      expect(batchReadiness(reloaded)).toMatchObject({ canConfirm: true });
      const newLine = reloaded.invoices.flatMap((i) => i.lines).find((l) => l.newProductDraft)!;
      expect(newLine.newProductDraft?.sku).toMatch(/^DIFUSOR-NUEVO/);
      expect(typeof newLine.unitTotalMinor).toBe('bigint');

      const confirmed = await service.confirmBatch(staged.batch.id, null);
      expect(confirmed.status).toBe('confirmed');
      expect(confirmed.summary?.productsCreated).toBe(1);
      expect(confirmed.summary?.inventoryTotalCrcMinor).toBe(1_605_000n + 1_200_000n);
      expect(confirmed.summary?.personalTotalCrcMinor).toBe(300_000n);

      const [productRow] = await db.select().from(schema.products).where(sql`${schema.products.id} = ${existing.id}`);
      expect(productRow?.stockQuantity).toBe(3);
      expect(productRow?.lastUnitCostCrcMinor).toBe(535_000n);

      const created = await db.select().from(schema.products).where(sql`${schema.products.name} = ${`Difusor Nuevo ${tag}`}`);
      expect(created[0]).toMatchObject({ stockQuantity: 4, status: 'active', published: false, priceGrossMinor: 900_000n });

      const exp = await db.select().from(schema.expenses).where(sql`${schema.expenses.receiptRef} = ${`IT-${tag}-1`}`);
      expect(exp).toHaveLength(1);
      expect(exp[0]).toMatchObject({ category: 'packaging', paymentMethod: 'other', amountCrcMinor: 200_000n });

      const purchasesRows = await db.select().from(schema.purchases).where(sql`${schema.purchases.sourceDocumentRef} like ${`IT-${tag}-%`}`);
      expect(purchasesRows).toHaveLength(2);
      expect(purchasesRows.every((p) => p.sourceChannel === 'excel')).toBe(true);

      // Reimportar las mismas facturas queda bloqueado.
      const again = await service.stageBatch({
        sourceFilename: 'it2.xlsx', fileSha256: `sha2-${tag}`,
        records: records([{ ...base, numero_factura: ` it-${tag}-1 `, producto: `Vela Prueba ${tag}`, cantidad: '1', costo_unitario: '5000' }]),
      });
      if (!again.ok) throw new Error('rowErrors');
      expect(again.batch.invoices[0]?.status).toBe('blocked_duplicate');
    });
  });

  it('un fallo en la segunda factura revierte TODO el lote (savepoint real)', async () => {
    await inRolledBackTransaction(async (db) => {
      const tag = uid();
      const catalog = new CatalogService(new DrizzleCatalogRepository(db));
      const service = buildService(db);
      const barcode = '4006381333931';

      const a = await catalog.createProduct({ sku: `T-${tag}-A`, name: `Crema Prueba ${tag}`, categoryCode: 'BODY', priceMajor: '6000' });
      const taken = await catalog.createProduct({ sku: `T-${tag}-B`, name: `Otro ${tag}`, categoryCode: 'BODY', priceMajor: '6000', barcode });

      const staged = await service.stageBatch({
        sourceFilename: 'fail.xlsx', fileSha256: `shaf-${tag}`,
        records: records([
          { ...base, numero_factura: `IF-${tag}-1`, producto: `Crema Prueba ${tag}`, cantidad: '2', costo_unitario: '5000' },
          // barcode de otro producto con nombre muy distinto → la línea requiere revisión; la forzamos como nuevo con ese barcode
          { ...base, numero_factura: `IF-${tag}-2`, producto: 'Xilofono Quimera', cantidad: '1', costo_unitario: '1000', linea: 'HOME' },
        ]),
      });
      if (!staged.ok) throw new Error(JSON.stringify(staged.rowErrors));

      // Inyecta el conflicto: el borrador del producto nuevo reclama un SKU ya usado por `taken`.
      const importRepo = new DrizzleImportRepository(db);
      const shoeLine = staged.batch.invoices.flatMap((i) => i.lines).find((l) => l.newProductDraft)!;
      expect(shoeLine, 'la línea del producto nuevo debe tener borrador').toBeDefined();
      await importRepo.saveLine({
        ...shoeLine,
        newProductDraft: { ...shoeLine.newProductDraft!, sku: `T-${tag}-B` },
      });

      await expect(service.confirmBatch(staged.batch.id)).rejects.toThrow(/SKU/);

      const [row] = await db.select().from(schema.products).where(sql`${schema.products.id} = ${a.id}`);
      expect(row?.stockQuantity).toBe(0);
      const leftover = await db.select().from(schema.purchases).where(sql`${schema.purchases.sourceDocumentRef} like ${`IF-${tag}-%`}`);
      expect(leftover).toHaveLength(0);
      const after = await service.getBatch(staged.batch.id);
      expect(after.status).toBe('draft');
      expect(taken.barcode).toBe(barcode);
    });
  });

  it('editar la cabecera persiste en PostgreSQL y respeta el número único del lote', async () => {
    await inRolledBackTransaction(async (db) => {
      const tag = uid();
      const service = buildService(db);
      const staged = await service.stageBatch({
        sourceFilename: 'header.xlsx',
        fileSha256: `sha-h-${tag}`,
        records: records([
          { ...base, numero_factura: `IH-${tag}-1`, producto: 'Gastos varios', destino: 'personal', cantidad: '1', costo_unitario: '1000' },
          { ...base, numero_factura: `IH-${tag}-2`, producto: 'Gastos varios', destino: 'personal', cantidad: '1', costo_unitario: '1000' },
        ]),
      });
      if (!staged.ok) throw new Error(JSON.stringify(staged.rowErrors));

      const first = staged.batch.invoices.find((invoice) => invoice.invoiceNumber === `IH-${tag}-1`)!;
      const updated = await service.updateInvoiceHeader(staged.batch.id, first.id, {
        invoiceNumber: `IH-${tag}-1B`,
        invoiceDate: '2026-12-01',
        supplierName: 'Proveedor DB',
        currency: 'USD',
        exchangeRateUsed: '',
        declaredTotalMajor: '10.00',
      });
      expect(updated).toMatchObject({
        invoiceNumber: `IH-${tag}-1B`,
        supplierName: 'Proveedor DB',
        currency: 'USD',
        exchangeRateUsed: '510.0000',
        declaredTotalMinor: 1_000n,
      });

      const reloaded = await service.getBatch(staged.batch.id);
      const persisted = reloaded.invoices.find((invoice) => invoice.id === first.id)!;
      expect(persisted).toMatchObject({
        invoiceNumber: `IH-${tag}-1B`,
        supplierName: 'Proveedor DB',
        currency: 'USD',
        exchangeRateUsed: '510.0000',
        declaredTotalMinor: 1_000n,
      });
      expect(persisted.invoiceDate.toISOString().slice(0, 10)).toBe('2026-12-01');

      const second = staged.batch.invoices.find((invoice) => invoice.invoiceNumber === `IH-${tag}-2`)!;
      await expect(
        service.updateInvoiceHeader(staged.batch.id, second.id, {
          invoiceNumber: `IH-${tag}-1B`,
          invoiceDate: '2026-12-01',
          supplierName: null,
          currency: 'CRC',
          exchangeRateUsed: null,
          declaredTotalMajor: null,
        }),
      ).rejects.toThrow(/Ya existe otra factura/);
    });
  });

  it('el índice único rechaza una factura repetida aunque se salte el chequeo previo', async () => {
    await inRolledBackTransaction(async (db) => {
      const tag = uid();
      const catalog = new CatalogService(new DrizzleCatalogRepository(db));
      const product = await catalog.createProduct({ sku: `T-${tag}-A`, name: `Prod ${tag}`, categoryCode: 'HOME', priceMajor: '1000' });
      const repository = new DrizzlePurchaseRepository(db);
      const data = {
        purchaseDate: new Date(), currency: 'CRC' as const, exchangeRateUsed: '1.0000',
        totalPaidOriginalMinor: 100_000n, totalPaidCrcMinor: 100_000n, taxRateInformativeBps: null,
        taxAmountInformativeMinor: null, sourceDocumentRef: `UQ-${tag}`, sourceChannel: 'manual' as const,
        supplierId: null, notes: null, rawMetadata: null, createdByUserId: null,
        items: [{ productId: product.id, quantity: 1, finalUnitCostOriginalMinor: 100_000n, finalUnitCostCrcMinor: 100_000n, lineTotalOriginalMinor: 100_000n, lineTotalCrcMinor: 100_000n }],
      };
      await repository.recordPurchase(data);
      await expect(repository.recordPurchase({ ...data, sourceDocumentRef: ` uq-${tag} ` })).rejects.toBeInstanceOf(DuplicateInvoiceError);

      // Y el servicio lo detecta antes con el chequeo previo.
      const service = new PurchaseService(repository);
      await expect(
        service.recordPurchase({ currency: 'CRC', exchangeRateUsed: '1', sourceDocumentRef: `uq-${tag}`, items: [{ productId: product.id, quantity: 1, finalUnitCostMajor: '10' }] }),
      ).rejects.toBeInstanceOf(DuplicateInvoiceError);
    });
  });
});
