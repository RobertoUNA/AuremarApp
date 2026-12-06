import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import type { CurrencyCode, MinorUnits } from '@/core/money';
import { products } from '@/modules/catalog/schema';
import type { InMemoryCatalogStore } from '@/modules/catalog/repository';
import type { InMemoryPurchaseRepository } from '@/modules/purchases/repository';
import { purchaseItems, purchases } from '@/modules/purchases/schema';
import { normalizeInvoiceNumber } from './domain/normalize';
import type { MatchSuggestion } from './domain/match';
import type { PriceAlert } from './domain/price-alert';
import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  LineDestination,
  NewProductDraft,
  StagedLine,
  StagingIssue,
  StagingProduct,
} from './domain/staging';
import { importBatches, importInvoices, importLines } from './schema';
import type {
  BatchStatus,
  CreateBatchInput,
  ImportBatchSummary,
  ImportBatchView,
  ImportInvoiceView,
  ImportLineView,
  ImportRepository,
  InvoiceViewStatus,
} from './types';

// ---------------------------------------------------------------------------
// Serialización de campos JSON (bigint no es JSON-safe)
// ---------------------------------------------------------------------------

interface PriceAlertJson {
  kind: PriceAlert['kind'];
  previousCrcMinor: string;
  currentCrcMinor: string;
  diffBps: number;
  minHistoryCrcMinor: string | null;
  maxHistoryCrcMinor: string | null;
  message: string;
}

function serializePriceAlert(alert: PriceAlert | null): PriceAlertJson | null {
  if (!alert) return null;
  return {
    kind: alert.kind,
    previousCrcMinor: alert.previousCrcMinor.toString(),
    currentCrcMinor: alert.currentCrcMinor.toString(),
    diffBps: alert.diffBps,
    minHistoryCrcMinor: alert.minHistoryCrcMinor?.toString() ?? null,
    maxHistoryCrcMinor: alert.maxHistoryCrcMinor?.toString() ?? null,
    message: alert.message,
  };
}

function deserializePriceAlert(json: PriceAlertJson | null): PriceAlert | null {
  if (!json) return null;
  return {
    kind: json.kind,
    previousCrcMinor: BigInt(json.previousCrcMinor),
    currentCrcMinor: BigInt(json.currentCrcMinor),
    diffBps: json.diffBps,
    minHistoryCrcMinor: json.minHistoryCrcMinor === null ? null : BigInt(json.minHistoryCrcMinor),
    maxHistoryCrcMinor: json.maxHistoryCrcMinor === null ? null : BigInt(json.maxHistoryCrcMinor),
    message: json.message,
  };
}

function serializeRaw(raw: StagedLine['raw']): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(raw)) {
    out[key] = value instanceof Date ? value.toISOString() : (value ?? null);
  }
  return out;
}

function serializeSummary(summary: ImportBatchSummary) {
  return {
    ...summary,
    inventoryTotalCrcMinor: summary.inventoryTotalCrcMinor.toString(),
    expenseTotalCrcMinor: summary.expenseTotalCrcMinor.toString(),
    personalTotalCrcMinor: summary.personalTotalCrcMinor.toString(),
  };
}

function deserializeSummary(json: unknown): ImportBatchSummary | null {
  if (!json || typeof json !== 'object') return null;
  const value = json as Record<string, string | number>;
  return {
    invoicesConfirmed: Number(value.invoicesConfirmed),
    productsCreated: Number(value.productsCreated),
    unitsReceived: Number(value.unitsReceived),
    inventoryTotalCrcMinor: BigInt(value.inventoryTotalCrcMinor ?? 0),
    expenseTotalCrcMinor: BigInt(value.expenseTotalCrcMinor ?? 0),
    personalTotalCrcMinor: BigInt(value.personalTotalCrcMinor ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Implementación en memoria (pruebas)
// ---------------------------------------------------------------------------

export interface InMemoryImportDeps {
  readonly store: InMemoryCatalogStore;
  readonly purchases: InMemoryPurchaseRepository;
}

function toLineView(line: StagedLine, invoiceId: string): ImportLineView {
  return {
    ...line,
    id: crypto.randomUUID(),
    invoiceId,
    alertAcknowledged: false,
    expenseId: null,
  };
}

export class InMemoryImportRepository implements ImportRepository {
  batches = new Map<string, ImportBatchView>();

  constructor(private readonly deps: InMemoryImportDeps) {}

  snapshot(): Map<string, ImportBatchView> {
    return new Map(this.batches);
  }

  restore(snapshot: Map<string, ImportBatchView>): void {
    this.batches = snapshot;
  }

  async createBatch(input: CreateBatchInput): Promise<ImportBatchView> {
    const batchId = crypto.randomUUID();
    const invoices: ImportInvoiceView[] = input.invoices.map((invoice) => {
      const invoiceId = crypto.randomUUID();
      const { lines, status, ...rest } = invoice;
      return {
        ...rest,
        id: invoiceId,
        batchId,
        status,
        purchaseId: null,
        lines: lines.map((line) => toLineView(line, invoiceId)),
      };
    });
    const batch: ImportBatchView = {
      id: batchId,
      status: 'draft',
      sourceFilename: input.sourceFilename,
      fileSha256: input.fileSha256,
      createdByUserId: input.createdByUserId,
      createdAt: new Date(),
      confirmedAt: null,
      summary: null,
      invoices,
    };
    this.batches.set(batchId, batch);
    return batch;
  }

  async getBatch(batchId: string): Promise<ImportBatchView | null> {
    return this.batches.get(batchId) ?? null;
  }

  async listBatches(limit: number = 20): Promise<ImportBatchView[]> {
    return [...this.batches.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async hasBatchWithFileSha(fileSha256: string): Promise<boolean> {
    return [...this.batches.values()].some((batch) => batch.fileSha256 === fileSha256);
  }

  private update(batchId: string, mutate: (batch: ImportBatchView) => ImportBatchView): void {
    const batch = this.batches.get(batchId);
    if (batch) this.batches.set(batchId, mutate(batch));
  }

  async saveLine(line: ImportLineView): Promise<void> {
    for (const batch of this.batches.values()) {
      if (!batch.invoices.some((invoice) => invoice.id === line.invoiceId)) continue;
      this.update(batch.id, (current) => ({
        ...current,
        invoices: current.invoices.map((invoice) =>
          invoice.id !== line.invoiceId
            ? invoice
            : { ...invoice, lines: invoice.lines.map((item) => (item.id === line.id ? line : item)) },
        ),
      }));
      return;
    }
  }

  async saveInvoice(invoice: ImportInvoiceView): Promise<void> {
    const batch = this.batches.get(invoice.batchId);
    if (!batch) return;
    this.update(batch.id, (current) => ({
      ...current,
      invoices: current.invoices.map((item) => (item.id === invoice.id ? invoice : item)),
    }));
  }

  async setInvoiceStatus(
    invoiceId: string,
    status: InvoiceViewStatus,
    purchaseId?: string | null,
  ): Promise<void> {
    for (const batch of this.batches.values()) {
      if (!batch.invoices.some((invoice) => invoice.id === invoiceId)) continue;
      this.update(batch.id, (current) => ({
        ...current,
        invoices: current.invoices.map((invoice) =>
          invoice.id !== invoiceId
            ? invoice
            : { ...invoice, status, purchaseId: purchaseId === undefined ? invoice.purchaseId : purchaseId },
        ),
      }));
      return;
    }
  }

  async setBatchStatus(batchId: string, status: BatchStatus, summary?: ImportBatchSummary): Promise<void> {
    this.update(batchId, (batch) => ({
      ...batch,
      status,
      summary: summary ?? batch.summary,
      confirmedAt: status === 'confirmed' ? new Date() : batch.confirmedAt,
    }));
  }

  async listStagingProducts(): Promise<StagingProduct[]> {
    const history = new Map<string, { min: MinorUnits; max: MinorUnits }>();
    for (const purchase of this.deps.purchases.records) {
      for (const item of purchase.items) {
        const cost = item.finalUnitCostCrcMinor;
        const current = history.get(item.productId);
        history.set(item.productId, {
          min: current && current.min < cost ? current.min : cost,
          max: current && current.max > cost ? current.max : cost,
        });
      }
    }
    return [...this.deps.store.products.values()].map((product) => ({
      id: product.id,
      sku: product.sku,
      name: product.name,
      barcode: product.barcode,
      lastUnitCostCrcMinor: product.lastUnitCostCrcMinor,
      minHistoryCrcMinor: history.get(product.id)?.min ?? null,
      maxHistoryCrcMinor: history.get(product.id)?.max ?? null,
    }));
  }

  async listKnownInvoiceRefs(normalizedNumbers: readonly string[]): Promise<Set<string>> {
    const wanted = new Set(normalizedNumbers);
    const known = new Set<string>();
    for (const purchase of this.deps.purchases.records) {
      if (!purchase.sourceDocumentRef) continue;
      const normalized = normalizeInvoiceNumber(purchase.sourceDocumentRef);
      if (wanted.has(normalized)) known.add(normalized);
    }
    for (const batch of this.batches.values()) {
      for (const invoice of batch.invoices) {
        if (invoice.status === 'confirmed' && wanted.has(invoice.invoiceNumberNormalized)) {
          known.add(invoice.invoiceNumberNormalized);
        }
      }
    }
    return known;
  }
}

// ---------------------------------------------------------------------------
// Implementación Drizzle (PostgreSQL)
// ---------------------------------------------------------------------------

type LineRow = typeof importLines.$inferSelect;
type InvoiceRow = typeof importInvoices.$inferSelect;
type BatchRow = typeof importBatches.$inferSelect;

function mapLineRow(row: LineRow): ImportLineView {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    rowNumber: row.rowNumber,
    raw: row.raw as StagedLine['raw'],
    productNameRaw: row.productNameRaw,
    barcode: row.barcode,
    sku: row.sku,
    quantity: row.quantity,
    unitBaseMinor: row.unitBaseMinor,
    taxBps: row.taxBps,
    taxIncluded: row.taxIncluded,
    unitTotalMinor: row.unitTotalMinor,
    lineTotalMinor: row.lineTotalMinor,
    destination: row.destination as LineDestination,
    expenseCategory: row.expenseCategory as ExpenseCategory | null,
    expensePaymentMethod: row.expensePaymentMethod as ExpensePaymentMethod | null,
    matchStatus: row.matchStatus as StagedLine['matchStatus'],
    matchMethod: row.matchMethod as StagedLine['matchMethod'],
    productId: row.productId,
    suggestions: row.suggestions as MatchSuggestion[],
    newProductDraft: row.newProductDraft as NewProductDraft | null,
    priceAlert: deserializePriceAlert(row.priceAlert as PriceAlertJson | null),
    alertAcknowledged: row.alertAcknowledged,
    issues: row.issues as StagingIssue[],
    expenseId: row.expenseId,
  };
}

function lineValues(line: StagedLine, invoiceId: string) {
  return {
    invoiceId,
    rowNumber: line.rowNumber,
    raw: serializeRaw(line.raw),
    productNameRaw: line.productNameRaw,
    barcode: line.barcode,
    sku: line.sku,
    quantity: line.quantity,
    unitBaseMinor: line.unitBaseMinor,
    taxBps: line.taxBps,
    taxIncluded: line.taxIncluded,
    unitTotalMinor: line.unitTotalMinor,
    lineTotalMinor: line.lineTotalMinor,
    destination: line.destination,
    expenseCategory: line.expenseCategory,
    expensePaymentMethod: line.expensePaymentMethod,
    matchStatus: line.matchStatus,
    matchMethod: line.matchMethod,
    productId: line.productId,
    suggestions: line.suggestions,
    newProductDraft: line.newProductDraft,
    priceAlert: serializePriceAlert(line.priceAlert),
    issues: line.issues,
  };
}

function mapInvoiceRow(row: InvoiceRow, lines: ImportLineView[]): ImportInvoiceView {
  return {
    id: row.id,
    batchId: row.batchId,
    invoiceNumber: row.invoiceNumber,
    invoiceNumberNormalized: row.invoiceNumberNormalized,
    invoiceDate: row.invoiceDate,
    supplierName: row.supplierName,
    currency: row.currency as CurrencyCode,
    exchangeRateUsed: row.exchangeRateUsed,
    declaredTotalMinor: row.declaredTotalMinor,
    computedTotalMinor: row.computedTotalMinor,
    status: row.status as InvoiceViewStatus,
    purchaseId: row.purchaseId,
    issues: row.issues as StagingIssue[],
    lines: lines.sort((a, b) => a.rowNumber - b.rowNumber),
  };
}

function mapBatchRow(row: BatchRow, invoices: ImportInvoiceView[]): ImportBatchView {
  return {
    id: row.id,
    status: row.status as BatchStatus,
    sourceFilename: row.sourceFilename,
    fileSha256: row.fileSha256,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    confirmedAt: row.confirmedAt,
    summary: deserializeSummary(row.summary),
    invoices,
  };
}

export class DrizzleImportRepository implements ImportRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async createBatch(input: CreateBatchInput): Promise<ImportBatchView> {
    const batchId = await this.database.transaction(async (tx) => {
      const [batch] = await tx
        .insert(importBatches)
        .values({
          sourceFilename: input.sourceFilename,
          fileSha256: input.fileSha256,
          createdByUserId: input.createdByUserId,
        })
        .returning({ id: importBatches.id });
      if (!batch) throw new Error('No se pudo crear el lote de importación.');

      for (const invoice of input.invoices) {
        const [row] = await tx
          .insert(importInvoices)
          .values({
            batchId: batch.id,
            invoiceNumber: invoice.invoiceNumber,
            invoiceNumberNormalized: invoice.invoiceNumberNormalized,
            invoiceDate: invoice.invoiceDate,
            supplierName: invoice.supplierName,
            currency: invoice.currency,
            exchangeRateUsed: invoice.exchangeRateUsed,
            declaredTotalMinor: invoice.declaredTotalMinor,
            computedTotalMinor: invoice.computedTotalMinor,
            status: invoice.status,
            issues: invoice.issues,
          })
          .returning({ id: importInvoices.id });
        if (!row) throw new Error('No se pudo crear la factura del lote.');
        if (invoice.lines.length > 0) {
          await tx.insert(importLines).values(invoice.lines.map((line) => lineValues(line, row.id)));
        }
      }
      return batch.id;
    });

    const created = await this.getBatch(batchId);
    if (!created) throw new Error('No se pudo leer el lote creado.');
    return created;
  }

  private async hydrate(batchRows: BatchRow[]): Promise<ImportBatchView[]> {
    if (batchRows.length === 0) return [];
    const batchIds = batchRows.map((row) => row.id);
    const invoiceRows = await this.database
      .select()
      .from(importInvoices)
      .where(inArray(importInvoices.batchId, batchIds));
    const invoiceIds = invoiceRows.map((row) => row.id);
    const lineRows =
      invoiceIds.length > 0
        ? await this.database.select().from(importLines).where(inArray(importLines.invoiceId, invoiceIds))
        : [];

    const linesByInvoice = new Map<string, ImportLineView[]>();
    for (const row of lineRows) {
      const list = linesByInvoice.get(row.invoiceId) ?? [];
      list.push(mapLineRow(row));
      linesByInvoice.set(row.invoiceId, list);
    }
    const invoicesByBatch = new Map<string, ImportInvoiceView[]>();
    for (const row of invoiceRows) {
      const list = invoicesByBatch.get(row.batchId) ?? [];
      list.push(mapInvoiceRow(row, linesByInvoice.get(row.id) ?? []));
      invoicesByBatch.set(row.batchId, list);
    }
    return batchRows.map((row) =>
      mapBatchRow(
        row,
        (invoicesByBatch.get(row.id) ?? []).sort((a, b) => a.invoiceNumber.localeCompare(b.invoiceNumber)),
      ),
    );
  }

  async getBatch(batchId: string): Promise<ImportBatchView | null> {
    const rows = await this.database.select().from(importBatches).where(eq(importBatches.id, batchId)).limit(1);
    const [batch] = await this.hydrate(rows);
    return batch ?? null;
  }

  async listBatches(limit: number = 20): Promise<ImportBatchView[]> {
    const rows = await this.database
      .select()
      .from(importBatches)
      .orderBy(desc(importBatches.createdAt))
      .limit(limit);
    return this.hydrate(rows);
  }

  async hasBatchWithFileSha(fileSha256: string): Promise<boolean> {
    const rows = await this.database
      .select({ id: importBatches.id })
      .from(importBatches)
      .where(eq(importBatches.fileSha256, fileSha256))
      .limit(1);
    return rows.length > 0;
  }

  async saveLine(line: ImportLineView): Promise<void> {
    const values = lineValues(line, line.invoiceId);
    await this.database
      .update(importLines)
      .set({
        destination: values.destination,
        expenseCategory: values.expenseCategory,
        expensePaymentMethod: values.expensePaymentMethod,
        matchStatus: values.matchStatus,
        matchMethod: values.matchMethod,
        productId: values.productId,
        suggestions: values.suggestions,
        newProductDraft: values.newProductDraft,
        priceAlert: values.priceAlert,
        alertAcknowledged: line.alertAcknowledged,
        issues: values.issues,
        expenseId: line.expenseId,
      })
      .where(eq(importLines.id, line.id));
  }

  async saveInvoice(invoice: ImportInvoiceView): Promise<void> {
    await this.database
      .update(importInvoices)
      .set({
        invoiceNumber: invoice.invoiceNumber,
        invoiceNumberNormalized: invoice.invoiceNumberNormalized,
        invoiceDate: invoice.invoiceDate,
        supplierName: invoice.supplierName,
        currency: invoice.currency,
        exchangeRateUsed: invoice.exchangeRateUsed,
        declaredTotalMinor: invoice.declaredTotalMinor,
        computedTotalMinor: invoice.computedTotalMinor,
        status: invoice.status,
        issues: invoice.issues,
      })
      .where(eq(importInvoices.id, invoice.id));
  }

  async setInvoiceStatus(
    invoiceId: string,
    status: InvoiceViewStatus,
    purchaseId?: string | null,
  ): Promise<void> {
    await this.database
      .update(importInvoices)
      .set(purchaseId === undefined ? { status } : { status, purchaseId })
      .where(eq(importInvoices.id, invoiceId));
  }

  async setBatchStatus(batchId: string, status: BatchStatus, summary?: ImportBatchSummary): Promise<void> {
    await this.database
      .update(importBatches)
      .set({
        status,
        ...(summary ? { summary: serializeSummary(summary) } : {}),
        ...(status === 'confirmed' ? { confirmedAt: new Date() } : {}),
      })
      .where(eq(importBatches.id, batchId));
  }

  async listStagingProducts(): Promise<StagingProduct[]> {
    const [productRows, historyRows] = await Promise.all([
      this.database.select().from(products),
      this.database
        .select({
          productId: purchaseItems.productId,
          min: sql`min(${purchaseItems.finalUnitCostCrcMinor})`.mapWith(purchaseItems.finalUnitCostCrcMinor),
          max: sql`max(${purchaseItems.finalUnitCostCrcMinor})`.mapWith(purchaseItems.finalUnitCostCrcMinor),
        })
        .from(purchaseItems)
        .groupBy(purchaseItems.productId),
    ]);
    const history = new Map(historyRows.map((row) => [row.productId, row]));
    return productRows.map((row) => ({
      id: row.id,
      sku: row.sku,
      name: row.name,
      barcode: row.barcode,
      lastUnitCostCrcMinor: row.lastUnitCostCrcMinor,
      minHistoryCrcMinor: history.get(row.id)?.min ?? null,
      maxHistoryCrcMinor: history.get(row.id)?.max ?? null,
    }));
  }

  async listKnownInvoiceRefs(normalizedNumbers: readonly string[]): Promise<Set<string>> {
    const known = new Set<string>();
    if (normalizedNumbers.length === 0) return known;
    const list = [...normalizedNumbers];

    const normalizedRef = sql<string>`upper(regexp_replace(btrim(${purchases.sourceDocumentRef}), '\\s+', ' ', 'g'))`;
    const purchaseRows = await this.database
      .select({ ref: normalizedRef })
      .from(purchases)
      .where(inArray(normalizedRef, list));
    for (const row of purchaseRows) known.add(row.ref);

    const importedRows = await this.database
      .select({ ref: importInvoices.invoiceNumberNormalized })
      .from(importInvoices)
      .where(
        and(eq(importInvoices.status, 'confirmed'), inArray(importInvoices.invoiceNumberNormalized, list)),
      );
    for (const row of importedRows) known.add(row.ref);

    return known;
  }
}

