import type { MinorUnits } from '@/core/money';
import type { StagedInvoice, StagedLine, StagingProduct } from './domain/staging';

export type BatchStatus = 'draft' | 'confirmed' | 'discarded';
export type InvoiceViewStatus = 'staged' | 'blocked_duplicate' | 'excluded' | 'confirmed';

export interface ImportLineView extends StagedLine {
  readonly id: string;
  readonly invoiceId: string;
  readonly alertAcknowledged: boolean;
  readonly expenseId: string | null;
}

export interface ImportInvoiceView extends Omit<StagedInvoice, 'status' | 'lines'> {
  readonly id: string;
  readonly batchId: string;
  readonly status: InvoiceViewStatus;
  readonly purchaseId: string | null;
  readonly lines: readonly ImportLineView[];
}

export interface ImportBatchView {
  readonly id: string;
  readonly status: BatchStatus;
  readonly sourceFilename: string;
  readonly fileSha256: string;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
  readonly confirmedAt: Date | null;
  readonly summary: ImportBatchSummary | null;
  readonly invoices: readonly ImportInvoiceView[];
}

export interface ImportBatchSummary {
  readonly invoicesConfirmed: number;
  readonly productsCreated: number;
  readonly unitsReceived: number;
  readonly inventoryTotalCrcMinor: MinorUnits;
  readonly expenseTotalCrcMinor: MinorUnits;
  readonly personalTotalCrcMinor: MinorUnits;
}

export interface CreateBatchInput {
  readonly sourceFilename: string;
  readonly fileSha256: string;
  readonly createdByUserId: string | null;
  readonly invoices: readonly StagedInvoice[];
}

export interface ImportRepository {
  createBatch(input: CreateBatchInput): Promise<ImportBatchView>;
  getBatch(batchId: string): Promise<ImportBatchView | null>;
  listBatches(limit?: number): Promise<ImportBatchView[]>;
  hasBatchWithFileSha(fileSha256: string): Promise<boolean>;
  saveLine(line: ImportLineView): Promise<void>;
  /** Guarda los campos de cabecera (y estado/issues) de una factura del lote. */
  saveInvoice(invoice: ImportInvoiceView): Promise<void>;
  setInvoiceStatus(
    invoiceId: string,
    status: InvoiceViewStatus,
    purchaseId?: string | null,
  ): Promise<void>;
  setBatchStatus(batchId: string, status: BatchStatus, summary?: ImportBatchSummary): Promise<void>;
  listStagingProducts(): Promise<StagingProduct[]>;
  /** Números de factura (normalizados) ya registrados en compras o en importaciones confirmadas. */
  listKnownInvoiceRefs(normalizedNumbers: readonly string[]): Promise<Set<string>>;
}

export class ImportBatchNotFoundError extends Error {
  constructor(batchId: string) {
    super(`No se encontró el lote de importación (${batchId}).`);
    this.name = 'ImportBatchNotFoundError';
  }
}

export class ImportBatchStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportBatchStateError';
  }
}

export class ImportNotReadyError extends Error {
  constructor(readonly blockers: readonly string[]) {
    super(`El lote tiene ${blockers.length} pendiente(s) por resolver antes de confirmar.`);
    this.name = 'ImportNotReadyError';
  }
}
