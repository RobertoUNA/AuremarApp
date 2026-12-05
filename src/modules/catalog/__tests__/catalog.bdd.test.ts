import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  DuplicateSkuError,
  InMemoryCatalogRepository,
} from '@/modules/catalog';

describe('Feature: Finished-Goods Product Catalog & 13% VAT Pricing', () => {
  it('Given a product priced with 13% VAT included, When created with initial stock, Then net + VAT === gross and initial_count kardex entry is recorded', async () => {
    const store = createInMemoryCatalogStore();
    const service = new CatalogService(new InMemoryCatalogRepository(store));

    const created = await service.createProduct({
      sku: '  sku-body-001 ',
      name: 'Colonia Botánica',
      categoryCode: 'body',
      presentation: '100 ml',
      currency: 'CRC',
      priceMajor: '11300.00',
      priceInputMode: 'gross_vat_included',
      initialStock: 12,
      minStockAlert: 5,
      status: 'active',
      published: true,
      createdByUserId: 'admin-1',
    });

    expect(created.sku).toBe('SKU-BODY-001');
    expect(created.categoryCode).toBe('BODY');
    expect(created.priceNetMinor).toBe(1_000_000n);
    expect(created.priceVatMinor).toBe(130_000n);
    expect(created.priceGrossMinor).toBe(1_130_000n);
    expect(created.priceNetMinor + created.priceVatMinor).toBe(created.priceGrossMinor);
    expect(created.stockQuantity).toBe(12);

    expect(store.movements).toHaveLength(1);
    expect(store.movements[0]).toMatchObject({
      productId: created.id,
      movementType: 'initial_count',
      previousStock: 0,
      quantityDelta: 12,
      resultingStock: 12,
    });
  });

  it('Given a net USD price, When created in net_plus_vat mode, Then 13% VAT is added cleanly on top', async () => {
    const service = new CatalogService(new InMemoryCatalogRepository());

    const created = await service.createProduct({
      sku: 'SKU-HOME-01',
      name: 'Vela Cerámica',
      categoryCode: 'HOME',
      currency: 'USD',
      priceMajor: '20.00',
      priceInputMode: 'net_plus_vat',
      initialStock: 0,
    });

    expect(created.priceNetMinor).toBe(2000n);
    expect(created.priceVatMinor).toBe(260n);
    expect(created.priceGrossMinor).toBe(2260n);
  });

  it('Given an existing SKU, When creating another product with the same normalized SKU, Then DuplicateSkuError is thrown', async () => {
    const service = new CatalogService(new InMemoryCatalogRepository());

    await service.createProduct({
      sku: 'SKU-MEN-01',
      name: 'Bálsamo Diario',
      categoryCode: 'MEN',
      priceMajor: '8500',
    });

    await expect(
      service.createProduct({
        sku: 'sku-men-01',
        name: 'Otro Producto',
        categoryCode: 'MEN',
        priceMajor: '9000',
      }),
    ).rejects.toThrow(DuplicateSkuError);
  });

  it('Given an active product with stock, When updated, Then commercial fields update without mutating stockQuantity directly', async () => {
    const store = createInMemoryCatalogStore();
    const service = new CatalogService(new InMemoryCatalogRepository(store));

    const created = await service.createProduct({
      sku: 'SKU-ACC-01',
      name: 'Collar Minimal',
      categoryCode: 'ACCESORIOS',
      priceMajor: '15000',
      initialStock: 8,
    });

    const updated = await service.updateProduct({
      id: created.id,
      sku: 'SKU-ACC-01',
      name: 'Collar Minimal Acero',
      categoryCode: 'ACCESORIOS',
      priceMajor: '16950',
      priceInputMode: 'gross_vat_included',
      minStockAlert: 3,
      status: 'active',
      published: true,
    });

    expect(updated.name).toBe('Collar Minimal Acero');
    expect(updated.priceNetMinor).toBe(1_500_000n);
    expect(updated.priceVatMinor).toBe(195_000n);
    expect(updated.stockQuantity).toBe(8);
  });

  it('Given mixed catalog items, When querying storefront catalog, Then only active, published, and in-stock products are returned', async () => {
    const service = new CatalogService(new InMemoryCatalogRepository());

    await service.createProduct({
      sku: 'SKU-PUB-IN',
      name: 'Visible Con Stock',
      categoryCode: 'BODY',
      priceMajor: '5000',
      initialStock: 4,
      status: 'active',
      published: true,
    });
    await service.createProduct({
      sku: 'SKU-PUB-OUT',
      name: 'Visible Sin Stock',
      categoryCode: 'BODY',
      priceMajor: '5000',
      initialStock: 0,
      status: 'active',
      published: true,
    });
    await service.createProduct({
      sku: 'SKU-DRAFT-IN',
      name: 'Borrador Con Stock',
      categoryCode: 'BODY',
      priceMajor: '5000',
      initialStock: 10,
      status: 'draft',
      published: true,
    });
    await service.createProduct({
      sku: 'SKU-HIDDEN-IN',
      name: 'Privado Con Stock',
      categoryCode: 'BODY',
      priceMajor: '5000',
      initialStock: 10,
      status: 'active',
      published: false,
    });

    const storefront = await service.listStorefrontCatalog();
    expect(storefront.map((p) => p.sku)).toEqual(['SKU-PUB-IN']);
  });
});
