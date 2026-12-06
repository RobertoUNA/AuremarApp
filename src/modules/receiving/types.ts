export type ReceivingCountStatus = 'open' | 'closed' | 'cancelled';

export type ReceivingLineResolution =
  | 'pending'
  | 'matched'
  | 'adjust_stock'
  | 'ignore_personal'
  | 'leave_pending';

export type DiscrepancyKind = 'matched' | 'shortage' | 'surplus';

export interface ReceivingCountLineView {
  readonly id: string;
  readonly countId: string;
  readonly productId: string | null;
  readonly barcodeScanned: string | null;
  readonly productNameSnapshot: string;
  readonly productSkuSnapshot: string | null;
  readonly productBarcode: string | null;
  readonly expectedQty: number;
  readonly receivedQty: number;
  /** delta = receivedQty - expectedQty (0 = coincide, <0 = faltante, >0 = sobrante) */
  readonly delta: number;
  readonly kind: DiscrepancyKind;
  readonly resolution: ReceivingLineResolution;
  readonly resolutionNotes: string | null;
  readonly updatedAt: Date;
}

export interface ReceivingCountSummary {
  readonly totalLines: number;
  readonly totalExpectedUnits: number;
  readonly totalReceivedUnits: number;
  readonly matchedLines: number;
  readonly shortageLines: number;
  readonly surplusLines: number;
  readonly adjustmentsApplied: number;
}

export interface ReceivingCountView {
  readonly id: string;
  readonly title: string;
  readonly status: ReceivingCountStatus;
  readonly purchaseIds: readonly string[];
  readonly notes: string | null;
  readonly summary: ReceivingCountSummary | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly closedAt: Date | null;
  readonly lines: readonly ReceivingCountLineView[];
}

export interface OpenReceivingCountInput {
  readonly title: string;
  readonly purchaseIds: readonly string[];
  readonly notes?: string | null;
  readonly createdByUserId?: string | null;
}

export interface RecordScanInput {
  readonly countId: string;
  readonly barcode?: string | null;
  readonly productId?: string | null;
  readonly delta?: number;
}

export interface RecordScanResult {
  readonly line: ReceivingCountLineView;
  readonly matchedExpected: boolean;
  readonly unknownBarcode: boolean;
}

export function classifyDiscrepancy(expectedQty: number, receivedQty: number): DiscrepancyKind {
  if (receivedQty === expectedQty) return 'matched';
  return receivedQty < expectedQty ? 'shortage' : 'surplus';
}

export class ReceivingCountNotFoundError extends Error {
  constructor(id: string) {
    super(`No se encontró la conciliación física (${id}).`);
    this.name = 'ReceivingCountNotFoundError';
  }
}

export class ReceivingCountStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReceivingCountStateError';
  }
}
