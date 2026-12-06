import { describe, expect, it } from 'vitest';
import {
  CatalogService,
  createInMemoryCatalogStore,
  DuplicateBarcodeError,
  InMemoryCatalogRepository,
  ProductInUseError,
} from '@/modules/catalog';

const baseProduct = {
  categoryCode: 'body',
  currency: 'CRC' as const,
  priceMajor: '11300.00',
};

function setup() {
  return new CatalogService(new InMemoryCatalogRepository(createInMemoryCatalogStore()));
}

describe('Feature: Código de barras en producto', () => {
  it('Given un producto con barcode, When se crea, Then se guarda normalizado y se encuentra por barcode', async () => {
    const service = setup();
    const created = await service.createProduct({
      ...baseProduct,
      sku: 'VELA-1',
      name: 'Vela Lavanda',
      barcode: ' 7501031311309 ',
    });
    expect(created.barcode).toBe('7501031311309');
  });

  it('Given un producto sin barcode, When se crea, Then barcode es null', async () => {
    const created = await setup().createProduct({ ...baseProduct, sku: 'VELA-2', name: 'Vela Vainilla' });
    expect(created.barcode).toBeNull();
  });

  it('Given un barcode ya usado, When creo otro producto con el mismo, Then falla con DuplicateBarcodeError', async () => {
    const service = setup();
    await service.createProduct({ ...baseProduct, sku: 'A1', name: 'Producto A', barcode: '7501031311309' });
    await expect(
      service.createProduct({ ...baseProduct, sku: 'B1', name: 'Producto B', barcode: '7501031311309' }),
    ).rejects.toBeInstanceOf(DuplicateBarcodeError);
  });

  it('Given dos productos sin barcode, When se crean, Then no chocan entre sí', async () => {
    const service = setup();
    await service.createProduct({ ...baseProduct, sku: 'A1', name: 'Producto A' });
    await expect(service.createProduct({ ...baseProduct, sku: 'B1', name: 'Producto B' })).resolves.toBeDefined();
  });

  it('Given un barcode con formato inválido, When se crea, Then se rechaza', async () => {
    await expect(
      setup().createProduct({ ...baseProduct, sku: 'C1', name: 'Producto C', barcode: '12345' }),
    ).rejects.toThrow();
  });

  it('Given un producto con barcode, When lo actualizo conservando su propio barcode, Then no es duplicado; con el de otro sí', async () => {
    const service = setup();
    const a = await service.createProduct({ ...baseProduct, sku: 'A1', name: 'Producto A', barcode: '7501031311309' });
    const b = await service.createProduct({ ...baseProduct, sku: 'B1', name: 'Producto B', barcode: '4006381333931' });

    await expect(
      service.updateProduct({ ...baseProduct, id: a.id, sku: 'A1', name: 'Producto A2', barcode: '7501031311309' }),
    ).resolves.toMatchObject({ name: 'Producto A2' });

    await expect(
      service.updateProduct({ ...baseProduct, id: b.id, sku: 'B1', name: 'Producto B', barcode: '7501031311309' }),
    ).rejects.toBeInstanceOf(DuplicateBarcodeError);
  });

  it('Given el barcode, When busco por texto, Then el producto aparece', async () => {
    const service = setup();
    await service.createProduct({ ...baseProduct, sku: 'A1', name: 'Producto A', barcode: '7501031311309' });
    const found = await service.listProducts({ search: '7501031311309' });
    expect(found).toHaveLength(1);
  });

  it('Given productos sin SKU con el mismo nombre y distinto barcode, When se crean, Then el SKU se genera automáticamente diferenciado por barcode', async () => {
    const service = setup();
    const first = await service.createProduct({
      ...baseProduct,
      name: 'Body Mist Vainilla',
      barcode: '7501031311309',
    });
    const second = await service.createProduct({
      ...baseProduct,
      name: 'Body Mist Vainilla',
      barcode: '4006381333931',
    });

    expect(first.sku).toBe('BODY-MIST-VAINILLA-1309');
    expect(second.sku).toBe('BODY-MIST-VAINILLA-3931');
    expect(first.sku).not.toBe(second.sku);
  });

  it('Given un producto existente, When se actualiza con SKU vacío, Then conserva su SKU actual', async () => {
    const service = setup();
    const created = await service.createProduct({
      ...baseProduct,
      name: 'Vela Cítrica',
      barcode: '7501031311309',
    });
    const updated = await service.updateProduct({
      ...baseProduct,
      id: created.id,
      sku: '',
      name: 'Vela Cítrica 200g',
      barcode: '7501031311309',
    });
    expect(updated.sku).toBe(created.sku);
  });

  it('Given un producto sin movimientos, When lo elimino, Then se borra; si tiene movimientos, lanza ProductInUseError', async () => {
    const service = setup();
    const libre = await service.createProduct({ ...baseProduct, name: 'Borrador libre', initialStock: 0 });
    await service.deleteProduct(libre.id);
    expect(await service.getProductById(libre.id)).toBeNull();

    const conStock = await service.createProduct({ ...baseProduct, name: 'Con stock', initialStock: 3 });
    await expect(service.deleteProduct(conStock.id)).rejects.toBeInstanceOf(ProductInUseError);
  });
});
