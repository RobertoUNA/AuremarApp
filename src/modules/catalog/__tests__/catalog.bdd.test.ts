import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  DuplicateSkuError,
  DuplicateTaxonomyCodeError,
  formatPresentation,
  InMemoryCatalogRepository,
  parsePresentation,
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

  it('Given dynamic catalog taxonomies, When seeded and extended with new types/collections, Then duplicates are blocked and products filter by productTypeCode', async () => {
    const service = new CatalogService(new InMemoryCatalogRepository());

    await service.ensureSeedTaxonomies([
      { groupKey: 'collection', code: 'BODY', label: 'Línea Corporal', sortOrder: 0 },
      { groupKey: 'product_type', code: 'COLONIA', label: 'Colonia / Fragancia', sortOrder: 0 },
    ]);
    // Idempotent second seed call should not fail or duplicate
    await service.ensureSeedTaxonomies([
      { groupKey: 'collection', code: 'BODY', label: 'Línea Corporal', sortOrder: 0 },
      { groupKey: 'product_type', code: 'COLONIA', label: 'Colonia / Fragancia', sortOrder: 0 },
    ]);

    const serum = await service.createTaxonomy({
      groupKey: 'product_type',
      code: 'serum',
      label: 'Sérum Facial',
      description: 'Tratamientos concentrados',
    });
    expect(serum.code).toBe('SERUM');
    expect(serum.active).toBe(true);

    await expect(
      service.createTaxonomy({
        groupKey: 'product_type',
        code: 'SERUM',
        label: 'Duplicado',
      }),
    ).rejects.toThrow(DuplicateTaxonomyCodeError);

    await service.createProduct({
      sku: 'SKU-SER-01',
      name: 'Sérum Nocturno',
      categoryCode: 'BODY',
      productTypeCode: 'serum',
      priceMajor: '16500',
    });
    await service.createProduct({
      sku: 'SKU-COL-01',
      name: 'Colonia Cítrica',
      categoryCode: 'BODY',
      productTypeCode: 'COLONIA',
      priceMajor: '12500',
    });

    const filtered = await service.listProducts({ productTypeCode: 'SERUM' });
    expect(filtered.map((p) => p.sku)).toEqual(['SKU-SER-01']);

    const toggled = await service.toggleTaxonomyStatus(serum.id, false);
    expect(toggled.active).toBe(false);

    const activeTypes = await service.listTaxonomies('product_type', { activeOnly: true });
    expect(activeTypes.map((t) => t.code)).toEqual(['COLONIA']);
  });

  it('Given product brand and ml/oz presentations, When formatted, parsed, and searched, Then brand and combined ml/oz work cleanly', async () => {
    expect(formatPresentation({ mode: 'ml', mlValue: '100' })).toBe('100 ml');
    expect(formatPresentation({ mode: 'oz', ozValue: '3.4' })).toBe('3.4 oz');
    expect(formatPresentation({ mode: 'both', mlValue: '236', ozValue: '8' })).toBe('236 ml / 8 oz');
    expect(formatPresentation({ mode: 'other', otherValue: '220 g' })).toBe('220 g');

    expect(parsePresentation('236 ml / 8 oz')).toEqual({
      mode: 'both',
      mlValue: '236',
      ozValue: '8',
      otherValue: '',
    });
    expect(parsePresentation('3.4 oz')).toEqual({
      mode: 'oz',
      mlValue: '',
      ozValue: '3.4',
      otherValue: '',
    });

    const service = new CatalogService(new InMemoryCatalogRepository());
    const created = await service.createProduct({
      sku: 'SKU-BR-01',
      name: 'Body Mist Vainilla',
      brand: 'Sol Botanical',
      categoryCode: 'BODY',
      presentation: formatPresentation({ mode: 'both', mlValue: '236', ozValue: '8' }),
      priceMajor: '13500',
    });

    expect(created.brand).toBe('Sol Botanical');
    expect(created.presentation).toBe('236 ml / 8 oz');

    const byBrand = await service.listProducts({ search: 'sol botanical' });
    expect(byBrand.map((p) => p.sku)).toEqual(['SKU-BR-01']);
  });
});
