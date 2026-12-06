import type { CurrencyCode, MajorAmountInput, MinorUnits } from '@/core/money';

export type PurchaseSourceChannel = 'manual' | 'excel' | 'xml_hacienda' | 'ocr';

export interface PurchaseItemRecord {
  readonly id: string;
  readonly purchaseId: string;
  readonly productId: string;
  readonly productSku: string;
  readonly productName: string;
  readonly quantity: number;
  readonly finalUnitCostOriginalMinor: MinorUnits;
  readonly finalUnitCostCrcMinor: MinorUnits;
  readonly lineTotalOriginalMinor: MinorUnits;
  readonly lineTotalCrcMinor: MinorUnits;
}

export interface PurchaseRecord {
  readonly id: string;
  readonly purchaseDate: Date;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly totalPaidOriginalMinor: MinorUnits;
  readonly totalPaidCrcMinor: MinorUnits;
  readonly taxRateInformativeBps: number | null;
  readonly taxAmountInformativeMinor: MinorUnits | null;
  readonly sourceDocumentRef: string | null;
  readonly sourceChannel: PurchaseSourceChannel;
  readonly supplierId: string | null;
  readonly notes: string | null;
  readonly rawMetadata: unknown;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly items: readonly PurchaseItemRecord[];
}

export interface RecordPurchaseItemInput {
  readonly productId: string;
  readonly quantity: number;
  readonly finalUnitCostMajor: MajorAmountInput;
}

export interface RecordPurchaseInput {
  readonly purchaseDate?: Date;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: MajorAmountInput;
  readonly items: readonly RecordPurchaseItemInput[];
  readonly taxRateInformativeBps?: number | null;
  readonly sourceDocumentRef?: string | null;
  readonly sourceChannel?: PurchaseSourceChannel;
  readonly supplierId?: string | null;
  readonly notes?: string | null;
  readonly rawMetadata?: unknown;
  readonly createdByUserId?: string | null;
}

export interface PurchasesSummary {
  readonly totalPurchases: number;
  readonly totalUnitsPurchased: number;
  readonly totalInvestedCrcMinor: MinorUnits;
}

export class DuplicateInvoiceError extends Error {
  constructor(invoiceRef: string) {
    super(`La factura "${invoiceRef}" ya fue registrada.`);
    this.name = 'DuplicateInvoiceError';
  }
}

export class PurchaseProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`El producto seleccionado en la compra no existe (${productId}).`);
    this.name = 'PurchaseProductNotFoundError';
  }
}
