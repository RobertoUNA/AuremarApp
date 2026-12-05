import type { CurrencyCode, MajorAmountInput, MinorUnits } from '@/core/money';

export type ProductStatus = 'active' | 'draft' | 'archived';

export type PriceInputMode = 'gross_vat_included' | 'net_plus_vat';

export interface ProductRecord {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly description: string | null;
  readonly categoryCode: string;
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
  readonly sku: string;
  readonly name: string;
  readonly description?: string | null;
  readonly categoryCode: string;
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
  readonly sku: string;
  readonly name: string;
  readonly description?: string | null;
  readonly categoryCode: string;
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
  readonly status?: ProductStatus;
  readonly publishedOnly?: boolean;
  readonly inStockOnly?: boolean;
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
