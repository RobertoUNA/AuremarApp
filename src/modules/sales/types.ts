import type { CurrencyCode, MajorAmountInput, MinorUnits } from '@/core/money';

export type SaleChannel = 'instagram' | 'whatsapp' | 'in_person' | 'fair' | 'web';

export type PaymentMethod = 'sinpe_movil' | 'bank_transfer' | 'cash' | 'card';

export interface SaleItemRecord {
  readonly id: string;
  readonly saleId: string;
  readonly productId: string;
  readonly productSku: string;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPriceGrossOriginalMinor: MinorUnits;
  readonly vatRateBps: number;
  readonly lineNetOriginalMinor: MinorUnits;
  readonly lineVatOriginalMinor: MinorUnits;
  readonly lineGrossOriginalMinor: MinorUnits;
  readonly lineGrossCrcMinor: MinorUnits;
  readonly unitCostCrcSnapshotMinor: MinorUnits;
  readonly lineCogsCrcMinor: MinorUnits;
}

export interface SaleRecord {
  readonly id: string;
  readonly saleDate: Date;
  readonly channel: SaleChannel;
  readonly paymentMethod: PaymentMethod;
  readonly paymentReference: string | null;
  readonly customerName: string | null;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly subtotalNetOriginalMinor: MinorUnits;
  readonly vatOriginalMinor: MinorUnits;
  readonly totalGrossOriginalMinor: MinorUnits;
  readonly subtotalNetCrcMinor: MinorUnits;
  readonly vatCrcMinor: MinorUnits;
  readonly totalGrossCrcMinor: MinorUnits;
  readonly totalCogsCrcMinor: MinorUnits;
  readonly notes: string | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly items: readonly SaleItemRecord[];
}

export interface RecordSaleItemInput {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceGrossMajor: MajorAmountInput;
  readonly vatRateBps?: number;
}

export interface RecordSaleInput {
  readonly saleDate?: Date;
  readonly channel: SaleChannel;
  readonly paymentMethod: PaymentMethod;
  readonly paymentReference?: string | null;
  readonly customerName?: string | null;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: MajorAmountInput;
  readonly items: readonly RecordSaleItemInput[];
  readonly notes?: string | null;
  readonly createdByUserId?: string | null;
}

export interface DateRangeFilter {
  readonly from?: Date;
  readonly to?: Date;
}

export interface SalesSummary {
  readonly totalSales: number;
  readonly totalUnitsSold: number;
  readonly subtotalNetCrcMinor: MinorUnits;
  readonly vatCollectedCrcMinor: MinorUnits;
  readonly totalGrossCrcMinor: MinorUnits;
  readonly totalCogsCrcMinor: MinorUnits;
}

export class SaleProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`El producto seleccionado en la venta no existe (${productId}).`);
    this.name = 'SaleProductNotFoundError';
  }
}

export class SaleInsufficientStockError extends Error {
  constructor(sku: string, available: number, requested: number) {
    super(
      `Stock insuficiente para vender "${sku}": disponibles ${available}, solicitadas ${requested}.`,
    );
    this.name = 'SaleInsufficientStockError';
  }
}
