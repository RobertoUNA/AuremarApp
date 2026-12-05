import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import {
  calculateWeightedAverageCostCrc,
  InMemoryPurchaseRepository,
  PurchaseProductNotFoundError,
  PurchaseService,
} from '@/modules/purchases';

describe('Feature: Agile Purchases (No Suppliers) with Frozen Exchange Rate & Weighted Avg Cost', () => {
  it('Given a product with 0 stock, When recording a CRC purchase, Then stock increases, purchase_in movement is logged, and unit costs update', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const purchases = new PurchaseService(new InMemoryPurchaseRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-PUR-01',
      name: 'Vela Cerámica',
      brand: 'Atelier Sur',
      categoryCode: 'HOME',
      priceMajor: '14500',
      initialStock: 0,
    });

    const recorded = await purchases.recordPurchase({
      currency: 'CRC',
      exchangeRateUsed: '445.26',
      items: [{ productId: product.id, quantity: 10, finalUnitCostMajor: '6500.00' }],
      taxRateInformativeBps: 700,
      sourceDocumentRef: 'FAC-1001',
      rawMetadata: { importer: 'manual_test' },
      createdByUserId: 'admin-1',
    });

    expect(recorded.currency).toBe('CRC');
    expect(recorded.exchangeRateUsed).toBe('445.2600');
    expect(recorded.totalPaidOriginalMinor).toBe(6_500_000n);
    expect(recorded.totalPaidCrcMinor).toBe(6_500_000n);
    expect(recorded.taxRateInformativeBps).toBe(700);
    expect(recorded.taxAmountInformativeMinor).toBeGreaterThan(0n);
    expect(recorded.supplierId).toBeNull();

    const updatedProduct = await catalog.getProductById(product.id);
    expect(updatedProduct?.stockQuantity).toBe(10);
    expect(updatedProduct?.lastUnitCostCrcMinor).toBe(650_000n);
    expect(updatedProduct?.avgUnitCostCrcMinor).toBe(650_000n);

    expect(store.movements).toHaveLength(1);
    expect(store.movements[0]).toMatchObject({
      productId: product.id,
      movementType: 'purchase_in',
      previousStock: 0,
      quantityDelta: 10,
      resultingStock: 10,
      referenceType: 'purchase',
      referenceId: recorded.id,
    });
  });

  it('Given existing inventory with cost, When recording a USD purchase at rate 500, Then USD converts and freezes in CRC and weighted average cost is exact', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const purchases = new PurchaseService(new InMemoryPurchaseRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-USD-01',
      name: 'Colonia Cítrica',
      categoryCode: 'BODY',
      priceMajor: '15000',
      initialStock: 0,
    });

    // Batch 1: 10 units @ ₡5,000.00
    await purchases.recordPurchase({
      currency: 'CRC',
      exchangeRateUsed: '500.00',
      items: [{ productId: product.id, quantity: 10, finalUnitCostMajor: '5000.00' }],
    });

    // Batch 2: 10 units @ $14.00 USD at ₡500.00/USD = ₡7,000.00 each
    const usdPurchase = await purchases.recordPurchase({
      currency: 'USD',
      exchangeRateUsed: '500.00',
      items: [{ productId: product.id, quantity: 10, finalUnitCostMajor: '14.00' }],
    });

    expect(usdPurchase.totalPaidOriginalMinor).toBe(14_000n); // $140.00
    expect(usdPurchase.totalPaidCrcMinor).toBe(7_000_000n); // ₡70,000.00

    const updated = await catalog.getProductById(product.id);
    expect(updated?.stockQuantity).toBe(20);
    expect(updated?.lastUnitCostCrcMinor).toBe(700_000n); // ₡7,000.00
    expect(updated?.avgUnitCostCrcMinor).toBe(600_000n); // (10*5000 + 10*7000) / 20 = ₡6,000.00

    const summary = await purchases.getSummary();
    expect(summary).toEqual({
      totalPurchases: 2,
      totalUnitsPurchased: 20,
      totalInvestedCrcMinor: 12_000_000n,
    });
  });

  it('Given a nonexistent product ID, When recording a purchase, Then PurchaseProductNotFoundError is thrown cleanly', async () => {
    const purchases = new PurchaseService(new InMemoryPurchaseRepository());

    await expect(
      purchases.recordPurchase({
        currency: 'CRC',
        exchangeRateUsed: '445.26',
        items: [
          {
            productId: crypto.randomUUID(),
            quantity: 2,
            finalUnitCostMajor: '3000',
          },
        ],
      }),
    ).rejects.toThrow(PurchaseProductNotFoundError);

    expect(
      calculateWeightedAverageCostCrc({
        previousStock: 0,
        previousAvgCostCrcMinor: 0n,
        incomingQuantity: 5,
        incomingUnitCostCrcMinor: 425_000n,
      }),
    ).toBe(425_000n);
  });
});
