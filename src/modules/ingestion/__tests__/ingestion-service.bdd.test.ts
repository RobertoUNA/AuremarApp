import { beforeEach, describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import { InMemoryExpenseRepository } from '@/modules/expenses';
import { InMemoryPurchaseRepository, PurchaseService, DuplicateInvoiceError } from '@/modules/purchases';
import {
  batchReadiness,
  ImportNotReadyError,
  InMemoryImportRepository,
  InMemoryUnitOfWork,
  IngestionService,
  rowsToRecords,
  type ImportBatchView,
} from '@/modules/ingestion';

const HEADERS = [
  'numero_factura', 'fecha', 'moneda', 'producto', 'cantidad', 'costo_unitario', 'destino',
  'barcode', 'impuesto_pct', 'impuesto_incluido', 'linea', 'categoria', 'categoria_gasto',
  'precio_venta_con_iva', 'total_factura',
];

type Row = Partial<Record<(typeof HEADERS)[number], string>>;

function records(rows: Row[]) {
  const table = [HEADERS, ...rows.map((row) => HEADERS.map((header) => row[header] ?? ''))];
  const result = rowsToRecords(table);
  expect(result.fileErrors).toEqual([]);
  return result.records;
}

const base = { fecha: '2026-11-05', moneda: 'CRC', destino: 'inventario' };

async function setup() {
  const store = createInMemoryCatalogStore();
  const catalogRepository = new InMemoryCatalogRepository(store);
  const catalog = new CatalogService(catalogRepository);
  const purchaseRepository = new InMemoryPurchaseRepository(store);
  const expenseRepository = new InMemoryExpenseRepository();
  const importRepository = new InMemoryImportRepository({ store, purchases: purchaseRepository });
  const unitOfWork = new InMemoryUnitOfWork({
    store, catalogRepository, purchaseRepository, expenseRepository, importRepository,
  });
  const service = new IngestionService({
    repository: importRepository,
    catalog,
    unitOfWork,
    getUsdRate: async () => '510',
  });
  const purchases = new PurchaseService(purchaseRepository);

  await catalog.ensureSeedTaxonomies([
    { groupKey: 'collection', code: 'HOME', label: 'HOME', description: null, sortOrder: 1 },
    { groupKey: 'collection', code: 'BODY', label: 'BODY', description: null, sortOrder: 2 },
  ]);
  const vela = await catalog.createProduct({
    sku: 'VELA-LAV', name: 'Vela Lavanda', barcode: '7501031311309', categoryCode: 'HOME', priceMajor: '9000',
  });
  const crema = await catalog.createProduct({
    sku: 'CREMA-ALOE', name: 'Crema Aloe', categoryCode: 'BODY', priceMajor: '6000',
  });
  // Historial: la vela costó 10 000 la última vez.
  await purchases.recordPurchase({
    currency: 'CRC', exchangeRateUsed: '510', sourceDocumentRef: 'OLD-1',
    items: [{ productId: vela.id, quantity: 2, finalUnitCostMajor: '10000' }],
  });

  const stage = async (rows: Row[], sha = 'sha-1') => {
    const result = await service.stageBatch({ sourceFilename: 'lote.xlsx', fileSha256: sha, records: records(rows) });
    if (!result.ok) throw new Error(JSON.stringify(result.rowErrors));
    return result;
  };

  return { service, store, catalog, vela, crema, purchaseRepository, expenseRepository, importRepository, stage };
}

type Ctx = Awaited<ReturnType<typeof setup>>;

function lineOf(batch: ImportBatchView, invoiceNumber: string, row: number) {
  const invoice = batch.invoices.find((item) => item.invoiceNumber === invoiceNumber)!;
  return invoice.lines.find((line) => line.rowNumber === row)!;
}

describe('Feature: Importación de compras por lotes', () => {
  let ctx: Ctx;
  beforeEach(async () => {
    ctx = await setup();
  });

  it('Given un Excel con 2 facturas, When lo cargo, Then queda en borrador sin tocar inventario', async () => {
    const stockBefore = ctx.store.products.get(ctx.crema.id)!.stockQuantity;
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-1', producto: 'Crema Aloe', cantidad: '3', costo_unitario: '5000' },
      { ...base, numero_factura: 'F-2', producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '10000' },
    ]);
    expect(batch.status).toBe('draft');
    expect(batch.invoices).toHaveLength(2);
    expect(ctx.store.products.get(ctx.crema.id)!.stockQuantity).toBe(stockBefore);
    expect(batchReadiness(batch).canConfirm).toBe(true);
  });

  it('Given facturas listas, When confirmo, Then sube el stock, se registran compras con total solo de inventario y movimientos', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-1', producto: 'Crema Aloe', cantidad: '3', costo_unitario: '5000', impuesto_pct: '7' },
      { ...base, numero_factura: 'F-1', producto: 'Chocolates', destino: 'personal', cantidad: '2', costo_unitario: '1500' },
      { ...base, numero_factura: 'F-1', producto: 'Cajas', destino: 'gasto_operativo', categoria_gasto: 'empaque', cantidad: '10', costo_unitario: '200' },
    ]);
    const confirmed = await ctx.service.confirmBatch(batch.id, 'u1');

    expect(confirmed.status).toBe('confirmed');
    expect(ctx.store.products.get(ctx.crema.id)!.stockQuantity).toBe(3);

    const purchase = ctx.purchaseRepository.records.find((p) => p.sourceDocumentRef === 'F-1')!;
    // 5 000 + 7 % = 5 350 por unidad × 3 = 16 050 → solo inventario
    expect(purchase.totalPaidCrcMinor).toBe(1_605_000n);
    expect(purchase.items).toHaveLength(1);
    expect(purchase.sourceChannel).toBe('excel');
    expect(purchase.taxRateInformativeBps).toBe(700);

    expect(ctx.expenseRepository.records).toHaveLength(1);
    expect(ctx.expenseRepository.records[0]).toMatchObject({
      category: 'packaging', amountCrcMinor: 200_000n, receiptRef: 'F-1', paymentMethod: 'other',
    });

    const summary = confirmed.summary!;
    expect(summary.personalTotalCrcMinor).toBe(300_000n);
    expect(summary.inventoryTotalCrcMinor).toBe(1_605_000n);
    expect(summary.unitsReceived).toBe(3);
    expect(ctx.store.movements.some((m) => m.movementType === 'purchase_in' && m.productId === ctx.crema.id)).toBe(true);
  });

  it('Given una factura ya registrada, When cargo el lote, Then queda bloqueada y exige excluirla', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: ' old-1 ', producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '10000' },
      { ...base, numero_factura: 'F-9', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const dup = batch.invoices.find((invoice) => invoice.status === 'blocked_duplicate')!;
    expect(dup).toBeDefined();
    expect(batchReadiness(batch).canConfirm).toBe(false);

    await ctx.service.setInvoiceExcluded(batch.id, dup.id, true);
    const refreshed = await ctx.service.getBatch(batch.id);
    expect(batchReadiness(refreshed).canConfirm).toBe(true);

    await ctx.service.confirmBatch(batch.id);
    expect(ctx.purchaseRepository.records.filter((p) => p.sourceDocumentRef === 'OLD-1')).toHaveLength(1);
    expect(ctx.purchaseRepository.records.some((p) => p.sourceDocumentRef === 'F-9')).toBe(true);
  });

  it('Given un precio +12 % frente al último, When intento confirmar, Then se bloquea hasta aceptar la alerta', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-3', producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '11200' },
    ]);
    const line = lineOf(batch, 'F-3', 2);
    expect(line.priceAlert?.diffBps).toBe(1200);
    await expect(ctx.service.confirmBatch(batch.id)).rejects.toBeInstanceOf(ImportNotReadyError);

    await ctx.service.acknowledgeAlert(batch.id, line.id, true);
    await expect(ctx.service.confirmBatch(batch.id)).resolves.toMatchObject({ status: 'confirmed' });
    expect(ctx.store.products.get(ctx.vela.id)!.lastUnitCostCrcMinor).toBe(1_120_000n);
  });

  it('Given un producto nuevo con línea y precio de venta, When confirmo, Then se crea activo con el costo y el stock de la compra', async () => {
    const { batch } = await ctx.stage([
      {
        ...base, numero_factura: 'F-4', producto: 'Difusor de bambú', cantidad: '4', costo_unitario: '3000',
        barcode: '4006381333931', linea: 'home', precio_venta_con_iva: '9000',
      },
    ]);
    await ctx.service.confirmBatch(batch.id);
    const created = [...ctx.store.products.values()].find((product) => product.name === 'Difusor de bambú')!;
    expect(created).toMatchObject({
      barcode: '4006381333931', categoryCode: 'HOME', status: 'active', published: false,
      priceGrossMinor: 900_000n, stockQuantity: 4, lastUnitCostCrcMinor: 300_000n,
    });
  });

  it('Given un producto nuevo sin línea, When la asigno en la revisión, Then se puede confirmar; sin precio queda borrador', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-5', producto: 'Jabón artesanal', cantidad: '2', costo_unitario: '1000' },
    ]);
    const line = lineOf(batch, 'F-5', 2);
    expect(batchReadiness(batch).canConfirm).toBe(false);

    await ctx.service.setNewProductDraft(batch.id, line.id, { collectionCode: 'body' });
    await ctx.service.confirmBatch(batch.id);
    const created = [...ctx.store.products.values()].find((product) => product.name === 'Jabón artesanal')!;
    expect(created).toMatchObject({ status: 'draft', priceGrossMinor: 0n, categoryCode: 'BODY' });
  });

  it('Given un SKU ya usado, When edito el borrador, Then se rechaza', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-6', producto: 'Jabón artesanal', cantidad: '2', costo_unitario: '1000' },
    ]);
    const line = lineOf(batch, 'F-6', 2);
    await expect(ctx.service.setNewProductDraft(batch.id, line.id, { sku: 'vela-lav' })).rejects.toThrow(/SKU/);
  });

  it('Given una coincidencia por nombre parecido, When asigno el producto a mano, Then se confirma contra ese producto', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-7', producto: 'Crema Aloe Vera', cantidad: '2', costo_unitario: '5000' },
    ]);
    const line = lineOf(batch, 'F-7', 2);
    expect(line.matchStatus).toBe('needs_review');
    await ctx.service.assignProduct(batch.id, line.id, ctx.crema.id);
    const refreshed = await ctx.service.getBatch(batch.id);
    expect(batchReadiness(refreshed).canConfirm).toBe(true);
    await ctx.service.confirmBatch(batch.id);
    expect(ctx.store.products.get(ctx.crema.id)!.stockQuantity).toBe(2);
  });

  it('Given una línea de inventario, When la cambio a personal, Then ya no afecta el inventario', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-8', producto: 'Crema Aloe', cantidad: '2', costo_unitario: '5000' },
      { ...base, numero_factura: 'F-8', producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '10000' },
    ]);
    const line = lineOf(batch, 'F-8', 2);
    await ctx.service.setLineDestination(batch.id, line.id, 'personal');
    await ctx.service.confirmBatch(batch.id);
    expect(ctx.store.products.get(ctx.crema.id)!.stockQuantity).toBe(0);
    expect(ctx.store.products.get(ctx.vela.id)!.stockQuantity).toBe(3);
  });

  it('Given un error en la segunda factura, When confirmo, Then no se persiste NINGUNA (atomicidad)', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-10', producto: 'Crema Aloe', cantidad: '2', costo_unitario: '5000' },
      {
        ...base, numero_factura: 'F-11', producto: 'Producto nuevo', cantidad: '1', costo_unitario: '1000',
        linea: 'home', barcode: '7501031311309', // barcode ya usado por la vela → falla al crear
      },
    ]);
    const before = {
      stock: ctx.store.products.get(ctx.crema.id)!.stockQuantity,
      purchases: ctx.purchaseRepository.records.length,
      products: ctx.store.products.size,
      movements: ctx.store.movements.length,
    };

    await expect(ctx.service.confirmBatch(batch.id)).rejects.toThrow();

    expect(ctx.store.products.get(ctx.crema.id)!.stockQuantity).toBe(before.stock);
    expect(ctx.purchaseRepository.records).toHaveLength(before.purchases);
    expect(ctx.store.products.size).toBe(before.products);
    expect(ctx.store.movements).toHaveLength(before.movements);
    const after = await ctx.service.getBatch(batch.id);
    expect(after.status).toBe('draft');
    expect(after.invoices.every((invoice) => invoice.status === 'staged')).toBe(true);
  });

  it('Given un lote confirmado, When intento confirmarlo otra vez o editarlo, Then se rechaza', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-12', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    await ctx.service.confirmBatch(batch.id);
    await expect(ctx.service.confirmBatch(batch.id)).rejects.toThrow(/ya fue confirmado/);
    await expect(
      ctx.service.setLineDestination(batch.id, lineOf(batch, 'F-12', 2).id, 'personal'),
    ).rejects.toThrow(/no se puede editar/);
  });

  it('Given una factura con solo gastos, When la confirmo, Then no crea compra y una segunda importación del mismo número queda bloqueada', async () => {
    const rows: Row[] = [
      { ...base, numero_factura: 'F-13', destino: 'gasto_operativo', categoria_gasto: 'regalias', producto: 'Regalías', cantidad: '1', costo_unitario: '8000' },
    ];
    const { batch } = await ctx.stage(rows);
    await ctx.service.confirmBatch(batch.id);
    expect(ctx.purchaseRepository.records.some((p) => p.sourceDocumentRef === 'F-13')).toBe(false);
    expect(ctx.expenseRepository.records[0]?.category).toBe('royalties');

    const second = await ctx.stage(rows, 'sha-2');
    expect(second.batch.invoices[0]?.status).toBe('blocked_duplicate');
  });

  it('Given el mismo archivo subido dos veces, When lo cargo de nuevo, Then avisa de archivo repetido', async () => {
    const rows: Row[] = [{ ...base, numero_factura: 'F-14', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' }];
    const first = await ctx.stage(rows, 'same');
    const second = await ctx.stage(rows, 'same');
    expect(first.duplicateFile).toBe(false);
    expect(second.duplicateFile).toBe(true);
  });

  it('Given errores de formato, When cargo el archivo, Then no se crea ningún lote', async () => {
    const result = await ctx.service.stageBatch({
      sourceFilename: 'malo.xlsx', fileSha256: 'bad',
      records: records([{ ...base, numero_factura: 'F-15', producto: 'Crema Aloe', cantidad: 'x', costo_unitario: '5000' }]),
    });
    expect(result.ok).toBe(false);
    expect(await ctx.importRepository.listBatches()).toHaveLength(0);
  });

  it('Given una factura en USD, When confirmo, Then la compra congela el tipo de cambio y el costo en colones', async () => {
    const { batch } = await ctx.stage([
      { ...base, moneda: 'USD', numero_factura: 'F-16', producto: 'Crema Aloe', cantidad: '2', costo_unitario: '10' },
    ]);
    await ctx.service.confirmBatch(batch.id);
    const purchase = ctx.purchaseRepository.records.find((p) => p.sourceDocumentRef === 'F-16')!;
    expect(purchase.currency).toBe('USD');
    expect(purchase.exchangeRateUsed).toBe('510.0000');
    expect(purchase.totalPaidOriginalMinor).toBe(2_000n);
    expect(purchase.totalPaidCrcMinor).toBe(1_020_000n);
  });

  it('Given la compra manual, When registro una factura ya importada, Then también se bloquea', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-17', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    await ctx.service.confirmBatch(batch.id);
    const purchases = new PurchaseService(ctx.purchaseRepository);
    await expect(
      purchases.recordPurchase({
        currency: 'CRC', exchangeRateUsed: '510', sourceDocumentRef: 'f-17',
        items: [{ productId: ctx.crema.id, quantity: 1, finalUnitCostMajor: '1000' }],
      }),
    ).rejects.toBeInstanceOf(DuplicateInvoiceError);
  });

  it('Given una factura en borrador, When edito la cabecera, Then se actualizan fecha, proveedor, total y cuadre', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-20', producto: 'Crema Aloe', cantidad: '2', costo_unitario: '5000' },
    ]);
    const invoice = batch.invoices[0]!;
    const updated = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-20B',
      invoiceDate: '2026-11-30',
      supplierName: 'Proveedor Nuevo',
      currency: 'CRC',
      exchangeRateUsed: '',
      declaredTotalMajor: '9000.00',
    });

    expect(updated).toMatchObject({
      invoiceNumber: 'F-20B',
      invoiceNumberNormalized: 'F-20B',
      supplierName: 'Proveedor Nuevo',
      currency: 'CRC',
      exchangeRateUsed: '1.0000',
      declaredTotalMinor: 900_000n,
      computedTotalMinor: 1_000_000n,
      status: 'staged',
    });
    expect(updated.invoiceDate.toISOString().slice(0, 10)).toBe('2026-11-30');
    expect(updated.issues.some((issue) => issue.code === 'cuadre')).toBe(true);

    const refreshed = await ctx.service.getBatch(batch.id);
    expect(refreshed.invoices[0]!.invoiceNumber).toBe('F-20B');
  });

  it('Given dos facturas en el lote, When repito el número, Then se rechaza', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-21', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
      { ...base, numero_factura: 'F-22', producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '10000' },
    ]);
    const second = batch.invoices.find((invoice) => invoice.invoiceNumber === 'F-22')!;
    await expect(
      ctx.service.updateInvoiceHeader(batch.id, second.id, {
        invoiceNumber: 'F-21',
        invoiceDate: '2026-11-05',
        supplierName: null,
        currency: 'CRC',
        exchangeRateUsed: null,
        declaredTotalMajor: null,
      }),
    ).rejects.toThrow(/Ya existe otra factura/);
  });

  it('Given una factura ya registrada en compras, When edito el número a esa, Then queda bloqueada y al corregir vuelve a pendiente', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-23', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const invoice = batch.invoices[0]!;
    const duplicated = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'OLD-1',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'CRC',
      exchangeRateUsed: null,
      declaredTotalMajor: null,
    });
    expect(duplicated.status).toBe('blocked_duplicate');
    expect(duplicated.issues.some((issue) => issue.code === 'factura_duplicada')).toBe(true);

    const fixed = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-23',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'CRC',
      exchangeRateUsed: null,
      declaredTotalMajor: null,
    });
    expect(fixed.status).toBe('staged');
    expect(fixed.issues.some((issue) => issue.code === 'factura_duplicada')).toBe(false);
  });

  it('Given una factura excluida, When edito la cabecera, Then sigue excluida', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-24', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const invoice = batch.invoices[0]!;
    await ctx.service.setInvoiceExcluded(batch.id, invoice.id, true);
    const updated = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-24B',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'CRC',
      exchangeRateUsed: null,
      declaredTotalMajor: null,
    });
    expect(updated.status).toBe('excluded');
  });

  it('Given una factura en CRC, When la cambio a USD sin tipo de cambio, Then usa el vigente y luego CRC vuelve a 1', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-25', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const invoice = batch.invoices[0]!;
    const usd = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-25',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'USD',
      exchangeRateUsed: '',
      declaredTotalMajor: null,
    });
    expect(usd.currency).toBe('USD');
    expect(usd.exchangeRateUsed).toBe('510.0000');

    const crc = await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-25',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'CRC',
      exchangeRateUsed: '999',
      declaredTotalMajor: null,
    });
    expect(crc.currency).toBe('CRC');
    expect(crc.exchangeRateUsed).toBe('1.0000');
  });

  it('Given una factura USD, When cambio el tipo de cambio, Then se recalcula la alerta de precio', async () => {
    const { batch } = await ctx.stage([
      {
        ...base, moneda: 'USD', numero_factura: 'F-26',
        producto: 'Vela Lavanda', cantidad: '1', costo_unitario: '10',
      },
    ]);
    const invoice = batch.invoices[0]!;
    const initial = invoice.lines[0]!.priceAlert!;
    expect(initial.diffBps).toBe(-4900);

    await ctx.service.acknowledgeAlert(batch.id, invoice.lines[0]!.id, true);
    await ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
      invoiceNumber: 'F-26',
      invoiceDate: '2026-11-05',
      supplierName: null,
      currency: 'USD',
      exchangeRateUsed: '2000',
      declaredTotalMajor: null,
    });

    const refreshed = await ctx.service.getBatch(batch.id);
    const line = refreshed.invoices[0]!.lines[0]!;
    expect(line.priceAlert?.diffBps).toBe(10000);
    expect(line.alertAcknowledged).toBe(false);
  });

  it('Given un lote confirmado, When edito la cabecera, Then se rechaza', async () => {
    const { batch } = await ctx.stage([
      { ...base, numero_factura: 'F-27', producto: 'Crema Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const invoice = batch.invoices[0]!;
    await ctx.service.confirmBatch(batch.id);
    await expect(
      ctx.service.updateInvoiceHeader(batch.id, invoice.id, {
        invoiceNumber: 'F-27B',
        invoiceDate: '2026-11-05',
        supplierName: null,
        currency: 'CRC',
        exchangeRateUsed: null,
        declaredTotalMajor: null,
      }),
    ).rejects.toThrow(/ya fue confirmada|no se puede editar/);
  });
});
