import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import {
  DuplicateInvoiceError,
  InMemoryPurchaseRepository,
  PurchaseService,
} from '@/modules/purchases';

async function setup() {
  const store = createInMemoryCatalogStore();
  const catalog = new CatalogService(new InMemoryCatalogRepository(store));
  const purchases = new PurchaseService(new InMemoryPurchaseRepository(store));
  const product = await catalog.createProduct({
    sku: 'VELA-1',
    name: 'Vela',
    categoryCode: 'home',
    priceMajor: '5000',
  });
  const purchase = (ref: string | null) =>
    purchases.recordPurchase({
      currency: 'CRC',
      exchangeRateUsed: '510',
      items: [{ productId: product.id, quantity: 1, finalUnitCostMajor: '1000' }],
      sourceDocumentRef: ref,
    });
  return { purchase };
}

describe('Feature: Bloqueo de factura duplicada en compras', () => {
  it('Given una factura registrada, When registro otra con el mismo número, Then falla aunque cambien mayúsculas o espacios', async () => {
    const { purchase } = await setup();
    await purchase('F-100');
    await expect(purchase('F-100')).rejects.toBeInstanceOf(DuplicateInvoiceError);
    await expect(purchase('  f-100 ')).rejects.toBeInstanceOf(DuplicateInvoiceError);
  });

  it('Given compras sin número de factura, When registro varias, Then no se bloquean entre sí', async () => {
    const { purchase } = await setup();
    await purchase(null);
    await expect(purchase(null)).resolves.toBeDefined();
  });

  it('Given facturas con números distintos, When las registro, Then ambas se guardan', async () => {
    const { purchase } = await setup();
    await purchase('F-1');
    await expect(purchase('F-2')).resolves.toMatchObject({ sourceDocumentRef: 'F-2' });
  });
});
