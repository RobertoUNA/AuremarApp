import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  InMemoryCatalogRepository,
} from '@/modules/catalog';
import {
  getStockHealthStatus,
  InMemoryInventoryRepository,
  InsufficientStockError,
  InventoryService,
  NoStockChangeError,
} from '@/modules/inventory';

describe('Feature: Audited Inventory Management & Immutable Kardex', () => {
  it('Given stock levels against minimum threshold, When evaluated, Then accurate stock health status is returned', () => {
    expect(getStockHealthStatus(0, 5)).toBe('out_of_stock');
    expect(getStockHealthStatus(5, 5)).toBe('low_stock');
    expect(getStockHealthStatus(1, 5)).toBe('low_stock');
    expect(getStockHealthStatus(6, 5)).toBe('in_stock');
  });

  it('Given a product with 10 units, When recording manual_in (+5) and sample_gift (-3), Then stock becomes 12 and kardex traces every delta', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const inventory = new InventoryService(new InMemoryInventoryRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-KARDEX-01',
      name: 'Crema Hidratante',
      categoryCode: 'BODY',
      priceMajor: '9500',
      initialStock: 10,
      minStockAlert: 4,
    });

    const afterEntry = await inventory.recordManualAdjustment({
      productId: product.id,
      mode: 'manual_in',
      quantity: 5,
      reason: 'Reposición de lote adicional',
      userId: 'admin-1',
    });

    expect(afterEntry.product.stockQuantity).toBe(15);
    expect(afterEntry.movement.previousStock).toBe(10);
    expect(afterEntry.movement.quantityDelta).toBe(5);
    expect(afterEntry.movement.resultingStock).toBe(15);

    const afterGift = await inventory.recordManualAdjustment({
      productId: product.id,
      mode: 'sample_gift',
      quantity: 3,
      reason: 'Muestras enviadas a creador de contenido',
      userId: 'admin-1',
    });

    expect(afterGift.product.stockQuantity).toBe(12);
    expect(afterGift.movement.quantityDelta).toBe(-3);

    const movements = await inventory.listProductMovements(product.id);
    expect(movements).toHaveLength(3);
  });

  it('Given a product with 4 units, When recording shrinkage of 6 units, Then InsufficientStockError is thrown and stock remains 4', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const inventory = new InventoryService(new InMemoryInventoryRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-NEG-01',
      name: 'Bruma Corporal',
      categoryCode: 'BODY',
      priceMajor: '7800',
      initialStock: 4,
    });

    await expect(
      inventory.recordManualAdjustment({
        productId: product.id,
        mode: 'shrinkage',
        quantity: 6,
        reason: 'Envases dañados en bodega',
      }),
    ).rejects.toThrow(InsufficientStockError);

    const current = await catalog.getProductById(product.id);
    expect(current?.stockQuantity).toBe(4);
    expect(store.movements).toHaveLength(1);
  });

  it('Given a product with 9 units, When recording physical recount of 6, Then delta is -3 and matching recount throws NoStockChangeError', async () => {
    const store = createInMemoryCatalogStore();
    const catalog = new CatalogService(new InMemoryCatalogRepository(store));
    const inventory = new InventoryService(new InMemoryInventoryRepository(store));

    const product = await catalog.createProduct({
      sku: 'SKU-REC-01',
      name: 'Vela Madera',
      categoryCode: 'HOME',
      priceMajor: '14000',
      initialStock: 9,
      minStockAlert: 6,
    });

    const adjusted = await inventory.recordManualAdjustment({
      productId: product.id,
      mode: 'recount_adjustment',
      quantity: 6,
      reason: 'Conteo físico mensual de bodega',
    });

    expect(adjusted.movement.quantityDelta).toBe(-3);
    expect(adjusted.product.stockQuantity).toBe(6);

    await expect(
      inventory.recordManualAdjustment({
        productId: product.id,
        mode: 'recount_adjustment',
        quantity: 6,
        reason: 'Segundo conteo idéntico',
      }),
    ).rejects.toThrow(NoStockChangeError);

    const summary = await inventory.getSummary();
    expect(summary).toEqual({
      totalProducts: 1,
      activeProducts: 1,
      totalUnits: 6,
      lowStockCount: 1,
      outOfStockCount: 0,
    });
  });
});
