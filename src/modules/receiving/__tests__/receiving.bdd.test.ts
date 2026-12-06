import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import { InMemoryInventoryRepository, InventoryService } from '@/modules/inventory';
import { InMemoryPurchaseRepository, PurchaseService } from '@/modules/purchases';
import {
  InMemoryReceivingRepository,
  ReceivingCountStateError,
  ReceivingService,
} from '@/modules/receiving';

async function setup() {
  const store = createInMemoryCatalogStore();
  const catalog = new CatalogService(new InMemoryCatalogRepository(store));
  const inventory = new InventoryService(new InMemoryInventoryRepository(store));
  const purchaseRepo = new InMemoryPurchaseRepository(store);
  const purchases = new PurchaseService(purchaseRepo);
  const receivingRepo = new InMemoryReceivingRepository({ store, purchases: purchaseRepo });
  const receiving = new ReceivingService({ repository: receivingRepo, catalog, inventory });

  const vela = await catalog.createProduct({
    sku: 'VELA-LAV',
    name: 'Vela Lavanda',
    barcode: '7501031311309',
    categoryCode: 'HOME',
    priceMajor: '9000',
  });
  const crema = await catalog.createProduct({
    sku: 'CREMA-ALOE',
    name: 'Crema Aloe',
    barcode: '4006381333931',
    categoryCode: 'BODY',
    priceMajor: '6000',
  });
  const extra = await catalog.createProduct({
    sku: 'JABON-EXTRA',
    name: 'Jabón Extra',
    barcode: '5901234123457',
    categoryCode: 'BODY',
    priceMajor: '4000',
  });

  // Dos compras distintas que comparten la Vela Lavanda (3 + 2 = 5 esperadas)
  const p1 = await purchases.recordPurchase({
    currency: 'CRC',
    exchangeRateUsed: '510',
    sourceDocumentRef: 'FAC-A',
    items: [
      { productId: vela.id, quantity: 3, finalUnitCostMajor: '5000' },
      { productId: crema.id, quantity: 2, finalUnitCostMajor: '3000' },
    ],
  });
  const p2 = await purchases.recordPurchase({
    currency: 'CRC',
    exchangeRateUsed: '510',
    sourceDocumentRef: 'FAC-B',
    items: [{ productId: vela.id, quantity: 2, finalUnitCostMajor: '5000' }],
  });

  return { store, receiving, vela, crema, extra, p1, p2 };
}

describe('Feature: Conciliación física de compras por escaneo (v2)', () => {
  it('Given un lote de 2 compras, When abro conciliación, Then agrupa las cantidades esperadas por producto', async () => {
    const { receiving, p1, p2, vela, crema } = await setup();
    const count = await receiving.openCount({
      title: 'Lote noviembre',
      purchaseIds: [p1.id, p2.id],
    });

    expect(count.status).toBe('open');
    expect(count.lines).toHaveLength(2);
    expect(count.lines.find((l) => l.productId === vela.id)?.expectedQty).toBe(5);
    expect(count.lines.find((l) => l.productId === crema.id)?.expectedQty).toBe(2);
  });

  it('Given escaneos que coinciden exactamente, When cierro, Then cierra sin ajustar inventario', async () => {
    const { receiving, store, p1, p2, vela, crema } = await setup();
    const count = await receiving.openCount({ title: 'Conteo exacto', purchaseIds: [p1.id, p2.id] });

    await receiving.recordScan({ countId: count.id, barcode: vela.barcode, delta: 5 });
    await receiving.recordScan({ countId: count.id, barcode: crema.barcode, delta: 2 });

    const closed = await receiving.closeCount(count.id, 'u1');
    expect(closed.status).toBe('closed');
    expect(closed.summary).toMatchObject({
      matchedLines: 2,
      shortageLines: 0,
      surplusLines: 0,
      adjustmentsApplied: 0,
    });
    expect(store.products.get(vela.id)?.stockQuantity).toBe(5);
    expect(store.products.get(crema.id)?.stockQuantity).toBe(2);
  });

  it('Given un faltante y un sobrante del catálogo y un código desconocido, When resuelvo y cierro, Then aplica solo los ajustes marcados', async () => {
    const { receiving, store, p1, vela, crema, extra } = await setup();
    const count = await receiving.openCount({ title: 'Conteo con diferencias', purchaseIds: [p1.id] });

    // Esperado: vela=3, crema=2. Escaneamos: vela=2 (faltante -1), crema=2 (ok), extra=1 (sobrante +1), desconocido=1
    await receiving.recordScan({ countId: count.id, barcode: vela.barcode, delta: 2 });
    await receiving.recordScan({ countId: count.id, barcode: crema.barcode, delta: 2 });
    const extraScan = await receiving.recordScan({ countId: count.id, barcode: extra.barcode });
    expect(extraScan.matchedExpected).toBe(false);
    expect(extraScan.unknownBarcode).toBe(false);

    const unknownScan = await receiving.recordScan({ countId: count.id, barcode: '123456789012' });
    expect(unknownScan.unknownBarcode).toBe(true);

    // No debe dejar cerrar sin resolver las discrepancias
    await expect(receiving.closeCount(count.id)).rejects.toBeInstanceOf(ReceivingCountStateError);

    const refreshed = await receiving.getCount(count.id);
    const velaLine = refreshed.lines.find((l) => l.productId === vela.id)!;
    const extraLine = refreshed.lines.find((l) => l.productId === extra.id)!;
    const unknownLine = refreshed.lines.find((l) => l.productId === null)!;

    // Faltante de vela → ajustar stock (-1); sobrante de extra → sumar stock (+1); desconocido → ignorar/personal
    await receiving.setLineResolution(count.id, velaLine.id, 'adjust_stock', 'No vino en caja');
    await receiving.setLineResolution(count.id, extraLine.id, 'adjust_stock', 'Regalía sin factura');
    await receiving.setLineResolution(count.id, unknownLine.id, 'ignore_personal', 'Artículo personal');

    const closed = await receiving.closeCount(count.id, 'u1');
    expect(closed.status).toBe('closed');
    expect(closed.summary).toMatchObject({
      matchedLines: 1,
      shortageLines: 1,
      surplusLines: 2,
      adjustmentsApplied: 2,
    });

    // Stock inicial era 5 de vela (3+2) → menos 1 faltante = 4; extra era 0 → más 1 = 1
    expect(store.products.get(vela.id)?.stockQuantity).toBe(4);
    expect(store.products.get(extra.id)?.stockQuantity).toBe(1);
    expect(store.movements.some((m) => m.reason.includes('Conteo con diferencias'))).toBe(true);
  });

  it('Given un código desconocido, When intento ajustar stock, Then lo rechaza', async () => {
    const { receiving, p1 } = await setup();
    const count = await receiving.openCount({ title: 'Test', purchaseIds: [p1.id] });
    const scan = await receiving.recordScan({ countId: count.id, barcode: '999999999999' });

    await expect(
      receiving.setLineResolution(count.id, scan.line.id, 'adjust_stock'),
    ).rejects.toBeInstanceOf(ReceivingCountStateError);
  });
});
