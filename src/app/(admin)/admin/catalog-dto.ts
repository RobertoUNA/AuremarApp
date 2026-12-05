import { brandConfig } from '@/brand/config';
import {
  convertMoney,
  formatMoney,
  minorToMajorString,
  type CurrencyCode,
} from '@/core/money';
import type {
  CatalogTaxonomyRecord,
  ProductRecord,
  ProductStatus,
  TaxonomyGroupKey,
} from '@/modules/catalog/types';
import { getStockHealthStatus } from '@/modules/inventory/service';
import type {
  InventoryMovementRecord,
  InventoryMovementType,
  StockHealthStatus,
} from '@/modules/inventory/types';

export interface ProductAdminDto {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly barcode: string;
  readonly brand: string;
  readonly description: string;
  readonly categoryCode: string;
  readonly productTypeCode: string;
  readonly presentation: string;
  readonly currency: CurrencyCode;
  readonly priceNetFormatted: string;
  readonly priceVatFormatted: string;
  readonly priceGrossFormatted: string;
  readonly priceGrossMinorString: string;
  readonly referenceAltCurrency: CurrencyCode;
  readonly referenceAltGrossFormatted: string;
  readonly priceGrossMajor: string;
  readonly lastUnitCostCrcFormatted: string | null;
  readonly avgUnitCostCrcFormatted: string | null;
  readonly vatRateBps: number;
  readonly stockQuantity: number;
  readonly minStockAlert: number;
  readonly stockStatus: StockHealthStatus;
  readonly status: ProductStatus;
  readonly published: boolean;
}

export interface CatalogTaxonomyDto {
  readonly id: string;
  readonly groupKey: TaxonomyGroupKey;
  readonly code: string;
  readonly label: string;
  readonly description: string;
  readonly active: boolean;
}

export interface InventoryMovementDto {
  readonly id: string;
  readonly productId: string;
  readonly movementType: InventoryMovementType;
  readonly movementLabel: string;
  readonly quantityDelta: number;
  readonly previousStock: number;
  readonly resultingStock: number;
  readonly reason: string;
  readonly createdAtFormatted: string;
}

const movementLabels: Record<InventoryMovementType, string> = {
  initial_count: 'Inventario inicial',
  manual_in: 'Entrada manual',
  recount_adjustment: 'Conteo físico',
  shrinkage: 'Merma / Daño',
  sample_gift: 'Muestra / Regalo',
  purchase_in: 'Compra',
  sale_out: 'Venta',
  sale_cancel_in: 'Devolución venta',
};

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: brandConfig.timeZone,
});

export function toProductAdminDto(
  product: ProductRecord,
  exchangeSellRate: string,
): ProductAdminDto {
  const altCurrency: CurrencyCode = product.currency === 'CRC' ? 'USD' : 'CRC';
  const altGrossMinor = convertMoney(
    product.priceGrossMinor,
    product.currency,
    altCurrency,
    exchangeSellRate,
  );

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    barcode: product.barcode ?? '',
    brand: product.brand ?? '',
    description: product.description ?? '',
    categoryCode: product.categoryCode,
    productTypeCode: product.productTypeCode ?? '',
    presentation: product.presentation ?? '',
    currency: product.currency,
    priceNetFormatted: formatMoney(product.priceNetMinor, product.currency),
    priceVatFormatted: formatMoney(product.priceVatMinor, product.currency),
    priceGrossFormatted: formatMoney(product.priceGrossMinor, product.currency),
    priceGrossMinorString: product.priceGrossMinor.toString(),
    referenceAltCurrency: altCurrency,
    referenceAltGrossFormatted: formatMoney(altGrossMinor, altCurrency),
    priceGrossMajor: minorToMajorString(product.priceGrossMinor),
    lastUnitCostCrcFormatted:
      product.lastUnitCostCrcMinor > 0n
        ? formatMoney(product.lastUnitCostCrcMinor, 'CRC')
        : null,
    avgUnitCostCrcFormatted:
      product.avgUnitCostCrcMinor > 0n
        ? formatMoney(product.avgUnitCostCrcMinor, 'CRC')
        : null,
    vatRateBps: product.vatRateBps,
    stockQuantity: product.stockQuantity,
    minStockAlert: product.minStockAlert,
    stockStatus: getStockHealthStatus(product.stockQuantity, product.minStockAlert),
    status: product.status,
    published: product.published,
  };
}

export function toCatalogTaxonomyDto(taxonomy: CatalogTaxonomyRecord): CatalogTaxonomyDto {
  return {
    id: taxonomy.id,
    groupKey: taxonomy.groupKey,
    code: taxonomy.code,
    label: taxonomy.label,
    description: taxonomy.description ?? '',
    active: taxonomy.active,
  };
}

export function toInventoryMovementDto(
  movement: InventoryMovementRecord,
): InventoryMovementDto {
  return {
    id: movement.id,
    productId: movement.productId,
    movementType: movement.movementType,
    movementLabel: movementLabels[movement.movementType] ?? movement.movementType,
    quantityDelta: movement.quantityDelta,
    previousStock: movement.previousStock,
    resultingStock: movement.resultingStock,
    reason: movement.reason,
    createdAtFormatted: dateFormatter.format(movement.createdAt),
  };
}
