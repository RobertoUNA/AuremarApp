import type { CurrencyCode, MajorAmountInput, MinorUnits } from '@/core/money';

export type ProductStatus = 'active' | 'draft' | 'archived';

export type PriceInputMode = 'gross_vat_included' | 'net_plus_vat';

export type TaxonomyGroupKey = 'collection' | 'product_type' | 'brand';

export interface CatalogTaxonomyRecord {
  readonly id: string;
  readonly groupKey: TaxonomyGroupKey;
  readonly code: string;
  readonly label: string;
  readonly description: string | null;
  readonly active: boolean;
  readonly sortOrder: number;
  readonly createdAt: Date;
}

export interface CreateTaxonomyInput {
  readonly groupKey: TaxonomyGroupKey;
  readonly code: string;
  readonly label: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface SeedTaxonomyInput {
  readonly groupKey: TaxonomyGroupKey;
  readonly code: string;
  readonly label: string;
  readonly description?: string | null;
  readonly sortOrder?: number;
}

export interface ProductRecord {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly barcode: string | null;
  readonly brand: string | null;
  readonly description: string | null;
  readonly categoryCode: string;
  readonly productTypeCode: string | null;
  readonly presentation: string | null;
  readonly imageUrl: string | null;
  readonly currency: CurrencyCode;
  readonly priceNetMinor: MinorUnits;
  readonly vatRateBps: number;
  readonly priceVatMinor: MinorUnits;
  readonly priceGrossMinor: MinorUnits;
  readonly lastUnitCostCrcMinor: MinorUnits;
  readonly avgUnitCostCrcMinor: MinorUnits;
  readonly stockQuantity: number;
  readonly minStockAlert: number;
  readonly status: ProductStatus;
  readonly published: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateProductInput {
  readonly sku?: string | null;
  readonly name: string;
  readonly barcode?: string | null;
  readonly brand?: string | null;
  readonly description?: string | null;
  readonly categoryCode: string;
  readonly productTypeCode?: string | null;
  readonly presentation?: string | null;
  readonly imageUrl?: string | null;
  readonly currency?: CurrencyCode;
  readonly priceMajor: MajorAmountInput;
  readonly priceInputMode?: PriceInputMode;
  readonly vatRateBps?: number;
  readonly initialStock?: number;
  readonly minStockAlert?: number;
  readonly status?: ProductStatus;
  readonly published?: boolean;
  readonly createdByUserId?: string | null;
}

export interface UpdateProductInput {
  readonly id: string;
  readonly sku?: string | null;
  readonly name: string;
  readonly barcode?: string | null;
  readonly brand?: string | null;
  readonly description?: string | null;
  readonly categoryCode: string;
  readonly productTypeCode?: string | null;
  readonly presentation?: string | null;
  readonly imageUrl?: string | null;
  readonly currency?: CurrencyCode;
  readonly priceMajor: MajorAmountInput;
  readonly priceInputMode?: PriceInputMode;
  readonly vatRateBps?: number;
  readonly minStockAlert?: number;
  readonly status?: ProductStatus;
  readonly published?: boolean;
}

export interface ListProductsFilter {
  readonly search?: string;
  readonly categoryCode?: string;
  readonly productTypeCode?: string;
  readonly status?: ProductStatus;
  readonly publishedOnly?: boolean;
  readonly inStockOnly?: boolean;
}

export class DuplicateBarcodeError extends Error {
  constructor(barcode: string) {
    super(`Ya existe un producto registrado con el código de barras "${barcode}".`);
    this.name = 'DuplicateBarcodeError';
  }
}

export class DuplicateSkuError extends Error {
  constructor(sku: string) {
    super(`Ya existe un producto registrado con el SKU "${sku}".`);
    this.name = 'DuplicateSkuError';
  }
}

export class ProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`No se encontró el producto solicitado (${productId}).`);
    this.name = 'ProductNotFoundError';
  }
}

export class ProductInUseError extends Error {
  constructor(productName?: string) {
    super(
      productName
        ? `No se puede eliminar "${productName}" porque tiene compras, ventas o movimientos de inventario registrados. Puedes archivarlo desde Editar.`
        : 'No se puede eliminar este producto porque tiene compras, ventas o movimientos de inventario registrados. Puedes archivarlo desde Editar.',
    );
    this.name = 'ProductInUseError';
  }
}

export class DuplicateTaxonomyCodeError extends Error {
  constructor(groupKey: TaxonomyGroupKey, code: string) {
    const groupName =
      groupKey === 'collection' ? 'línea' : groupKey === 'brand' ? 'marca' : 'tipo de producto';
    super(`Ya existe un registro de ${groupName} con el código "${code}".`);
    this.name = 'DuplicateTaxonomyCodeError';
  }
}

export class TaxonomyNotFoundError extends Error {
  constructor(taxonomyId: string) {
    super(`No se encontró la categoría o línea solicitada (${taxonomyId}).`);
    this.name = 'TaxonomyNotFoundError';
  }
}
