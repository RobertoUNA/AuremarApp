import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import { InMemoryPurchaseRepository, PurchaseService } from '@/modules/purchases';
import {
  InMemorySaleRepository,
  SaleInsufficientStockError,
  SaleService,
} from '@/modules/sales';

describe('Feature: Operational Sales with 13% VAT, Stock Deduction & COGS Freezing', () => {
  it('Given purchased stock with avg cost ₡6,000, When recording a CRC sale of 2 units at ₡11,300 each, Then stock deducts, IVA 13% is extracted, and COGS freezes at ₡12,000', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const purchases = new PurchaseService(new InMemoryPurchaseRepository(store));
    const sales = new SaleService(new InMemorySaleRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-SALE-01',
      name: 'Colonia Botánica',
      categoryCode: 'BODY',
      priceMajor: '11300.00',
      initialStock: 0,
    });

    await purchases.recordPurchase({
      currency: 'CRC',
      exchangeRateUsed: '445.26',
      items: [{ productId: product.id, quantity: 5, finalUnitCostMajor: '6000.00' }],
    });

    const recorded = await sales.recordSale({
      channel: 'whatsapp',
      paymentMethod: 'sinpe_movil',
      paymentReference: 'SINPE-9921',
      customerName: 'Cliente Prueba',
      currency: 'CRC',
      exchangeRateUsed: '445.26',
      items: [{ productId: product.id, quantity: 2, unitPriceGrossMajor: '11300.00' }],
    });

    expect(recorded.totalGrossOriginalMinor).toBe(2_260_000n); // ₡22,600.00
    expect(recorded.subtotalNetOriginalMinor).toBe(2_000_000n); // ₡20,000.00
    expect(recorded.vatOriginalMinor).toBe(260_000n); // ₡2,600.00
    expect(recorded.subtotalNetCrcMinor + recorded.vatCrcMinor).toBe(recorded.totalGrossCrcMinor);
    expect(recorded.totalCogsCrcMinor).toBe(1_200_000n); // 2 * ₡6,000.00

    const afterProduct = await catalog.getProductById(product.id);
    expect(afterProduct?.stockQuantity).toBe(3);

    const lastMovement = store.movements[store.movements.length - 1];
    expect(lastMovement).toMatchObject({
      productId: product.id,
      movementType: 'sale_out',
      previousStock: 5,
      quantityDelta: -2,
      resultingStock: 3,
      referenceType: 'sale',
      referenceId: recorded.id,
    });
  });

  it('Given 2 units in stock, When attempting to sell 4 units, Then SaleInsufficientStockError is thrown and inventory stays intact', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const sales = new SaleService(new InMemorySaleRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-SALE-LOW',
      name: 'Vela Pequeña',
      categoryCode: 'HOME',
      priceMajor: '8000',
      initialStock: 2,
    });

    await expect(
      sales.recordSale({
        channel: 'instagram',
        paymentMethod: 'cash',
        currency: 'CRC',
        exchangeRateUsed: '445.26',
        items: [{ productId: product.id, quantity: 4, unitPriceGrossMajor: '8000' }],
      }),
    ).rejects.toThrow(SaleInsufficientStockError);

    const unchanged = await catalog.getProductById(product.id);
    expect(unchanged?.stockQuantity).toBe(2);
  });

  it('Given a USD sale at rate 500, When recorded, Then CRC gross/net/VAT preserve exact invariant net + vat === gross', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const sales = new SaleService(new InMemorySaleRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-SALE-USD',
      name: 'Difusor Hogar',
      categoryCode: 'HOME',
      currency: 'USD',
      priceMajor: '22.60',
      initialStock: 6,
    });

    const sale = await sales.recordSale({
      channel: 'fair',
      paymentMethod: 'card',
      currency: 'USD',
      exchangeRateUsed: '500.00',
      items: [{ productId: product.id, quantity: 1, unitPriceGrossMajor: '22.60' }],
    });

    expect(sale.totalGrossOriginalMinor).toBe(2260n);
    expect(sale.subtotalNetOriginalMinor).toBe(2000n);
    expect(sale.vatOriginalMinor).toBe(260n);
    expect(sale.totalGrossCrcMinor).toBe(1_130_000n);
    expect(sale.subtotalNetCrcMinor + sale.vatCrcMinor).toBe(sale.totalGrossCrcMinor);
  });
});
