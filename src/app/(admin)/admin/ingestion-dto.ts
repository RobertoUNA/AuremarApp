import { brandConfig } from '@/brand/config';
import { convertMoney, formatMoney, minorToMajorString } from '@/core/money';
import {
  batchReadiness,
  invoiceBlockers,
  lineBlockers,
  type BatchStatus,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type ImportBatchSummary,
  type ImportBatchView,
  type ImportInvoiceView,
  type ImportLineView,
  type InvoiceViewStatus,
  type LineDestination,
  type MatchMethod,
  type MatchSuggestion,
  type NewProductDraft,
  type PriceAlert,
  type StagingIssue,
} from '@/modules/ingestion';

export interface ImportIssueDto {
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
}

export interface ImportSuggestionDto {
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly scorePercent: number;
}

export interface ImportPriceAlertDto {
  readonly message: string;
  readonly diffPercent: string;
  readonly acknowledged: boolean;
}

export interface ImportDraftDto {
  readonly key: string;
  readonly sku: string;
  readonly name: string;
  readonly brand: string;
  readonly presentation: string;
  readonly collectionCode: string;
  readonly productTypeCode: string;
  readonly priceGrossMajor: string;
  readonly status: 'active' | 'draft';
}

export interface ImportLineAdminDto {
  readonly id: string;
  readonly invoiceId: string;
  readonly rowNumber: number;
  readonly productNameRaw: string;
  readonly barcode: string;
  readonly sku: string;
  readonly quantity: number;
  readonly unitCostFormatted: string;
  readonly lineTotalFormatted: string;
  readonly lineTotalCrcFormatted: string;
  readonly taxLabel: string;
  readonly destination: LineDestination;
  readonly expenseCategory: ExpenseCategory | null;
  readonly expensePaymentMethod: ExpensePaymentMethod | null;
  readonly matchStatus: ImportLineView['matchStatus'];
  readonly matchMethod: MatchMethod | null;
  readonly productId: string | null;
  readonly matchedProductLabel: string | null;
  readonly suggestions: readonly ImportSuggestionDto[];
  readonly draft: ImportDraftDto | null;
  readonly priceAlert: ImportPriceAlertDto | null;
  readonly issues: readonly ImportIssueDto[];
  readonly blockers: readonly string[];
}

export interface ImportInvoiceAdminDto {
  readonly id: string;
  readonly invoiceNumber: string;
  readonly invoiceDateFormatted: string;
  readonly invoiceDateInput: string;
  readonly supplierName: string;
  readonly currency: ImportInvoiceView['currency'];
  readonly exchangeRateUsed: string;
  readonly declaredTotalFormatted: string | null;
  readonly declaredTotalMajor: string;
  readonly computedTotalFormatted: string;
  readonly computedTotalCrcFormatted: string;
  readonly status: InvoiceViewStatus;
  readonly issues: readonly ImportIssueDto[];
  readonly blockers: readonly string[];
  readonly lineCount: number;
  readonly units: number;
  readonly lines: readonly ImportLineAdminDto[];
}

export interface ImportBatchSummaryDto {
  readonly invoicesConfirmed: number;
  readonly productsCreated: number;
  readonly unitsReceived: number;
  readonly inventoryTotalFormatted: string;
  readonly expenseTotalFormatted: string;
  readonly personalTotalFormatted: string;
}

export interface ImportBatchReadinessDto {
  readonly canConfirm: boolean;
  readonly blockers: readonly string[];
  readonly confirmableInvoices: number;
}

export interface ImportBatchAdminDto {
  readonly id: string;
  readonly status: BatchStatus;
  readonly sourceFilename: string;
  readonly createdAtFormatted: string;
  readonly confirmedAtFormatted: string | null;
  readonly readiness: ImportBatchReadinessDto;
  readonly summary: ImportBatchSummaryDto | null;
  readonly invoices: readonly ImportInvoiceAdminDto[];
}

export interface ImportHistoryItemDto {
  readonly id: string;
  readonly status: BatchStatus;
  readonly sourceFilename: string;
  readonly createdAtFormatted: string;
  readonly confirmedAtFormatted: string | null;
  readonly invoiceCount: number;
  readonly unitsReceived: number;
  readonly productsCreated: number;
  readonly inventoryTotalFormatted: string | null;
}

export interface ImportProductOptionDto {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly barcode: string;
}

const dateTimeFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: brandConfig.timeZone,
});

const dateFormatter = new Intl.DateTimeFormat(brandConfig.locale, {
  dateStyle: 'medium',
  timeZone: brandConfig.timeZone,
});

const dateInputFormatter = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: brandConfig.timeZone,
});

function toDateInput(date: Date): string {
  const parts = dateInputFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function formatDiffPercent(diffBps: number): string {
  const sign = diffBps > 0 ? '+' : '';
  return `${sign}${(diffBps / 100).toFixed(1).replace('.', ',')} %`;
}

function toIssues(issues: readonly StagingIssue[]): ImportIssueDto[] {
  return issues.map((issue) => ({
    severity: issue.severity,
    code: issue.code,
    message: issue.message,
  }));
}

function toSuggestions(suggestions: readonly MatchSuggestion[]): ImportSuggestionDto[] {
  return suggestions.map((suggestion) => ({
    productId: suggestion.productId,
    sku: suggestion.sku,
    name: suggestion.name,
    scorePercent: Math.round(suggestion.score * 100),
  }));
}

function toPriceAlert(alert: PriceAlert | null, acknowledged: boolean): ImportPriceAlertDto | null {
  if (!alert) return null;
  return {
    message: alert.message,
    diffPercent: formatDiffPercent(alert.diffBps),
    acknowledged,
  };
}

function toDraft(draft: NewProductDraft | null): ImportDraftDto | null {
  if (!draft) return null;
  return {
    key: draft.key,
    sku: draft.sku,
    name: draft.name,
    brand: draft.brand ?? '',
    presentation: draft.presentation ?? '',
    collectionCode: draft.collectionCode ?? '',
    productTypeCode: draft.productTypeCode ?? '',
    priceGrossMajor: draft.priceGrossMajor ?? '',
    status: draft.status,
  };
}

function taxLabel(taxBps: number, taxIncluded: boolean): string {
  if (taxBps <= 0) return 'Sin impuesto';
  const pct = (taxBps / 100).toFixed(taxBps % 100 === 0 ? 0 : 2);
  return taxIncluded ? `${pct}% incluido` : `${pct}% + IVA`;
}

function toLineDto(
  line: ImportLineView,
  invoice: ImportInvoiceView,
  productsById: ReadonlyMap<string, ImportProductOptionDto>,
): ImportLineAdminDto {
  const product = line.productId ? productsById.get(line.productId) : undefined;
  return {
    id: line.id,
    invoiceId: line.invoiceId,
    rowNumber: line.rowNumber,
    productNameRaw: line.productNameRaw,
    barcode: line.barcode ?? '',
    sku: line.sku ?? '',
    quantity: line.quantity,
    unitCostFormatted: formatMoney(line.unitTotalMinor, invoice.currency),
    lineTotalFormatted: formatMoney(line.lineTotalMinor, invoice.currency),
    lineTotalCrcFormatted: formatMoney(
      convertMoney(line.lineTotalMinor, invoice.currency, 'CRC', invoice.exchangeRateUsed),
      'CRC',
    ),
    taxLabel: taxLabel(line.taxBps, line.taxIncluded),
    destination: line.destination,
    expenseCategory: line.expenseCategory,
    expensePaymentMethod: line.expensePaymentMethod,
    matchStatus: line.matchStatus,
    matchMethod: line.matchMethod,
    productId: line.productId,
    matchedProductLabel: product ? `${product.name} (${product.sku})` : null,
    suggestions: toSuggestions(line.suggestions),
    draft: toDraft(line.newProductDraft),
    priceAlert: toPriceAlert(line.priceAlert, line.alertAcknowledged),
    issues: toIssues(line.issues),
    blockers: lineBlockers(line),
  };
}

function toInvoiceDto(
  invoice: ImportInvoiceView,
  productsById: ReadonlyMap<string, ImportProductOptionDto>,
): ImportInvoiceAdminDto {
  const units = invoice.lines.reduce((total, line) => total + line.quantity, 0);
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    invoiceDateFormatted: dateFormatter.format(invoice.invoiceDate),
    invoiceDateInput: toDateInput(invoice.invoiceDate),
    supplierName: invoice.supplierName ?? '',
    currency: invoice.currency,
    exchangeRateUsed: invoice.exchangeRateUsed,
    declaredTotalFormatted:
      invoice.declaredTotalMinor === null
        ? null
        : formatMoney(invoice.declaredTotalMinor, invoice.currency),
    declaredTotalMajor:
      invoice.declaredTotalMinor === null ? '' : minorToMajorString(invoice.declaredTotalMinor),
    computedTotalFormatted: formatMoney(invoice.computedTotalMinor, invoice.currency),
    computedTotalCrcFormatted: formatMoney(
      convertMoney(invoice.computedTotalMinor, invoice.currency, 'CRC', invoice.exchangeRateUsed),
      'CRC',
    ),
    status: invoice.status,
    issues: toIssues(invoice.issues),
    blockers: invoiceBlockers(invoice),
    lineCount: invoice.lines.length,
    units,
    lines: invoice.lines.map((line) => toLineDto(line, invoice, productsById)),
  };
}

function toSummaryDto(summary: ImportBatchSummary): ImportBatchSummaryDto {
  return {
    invoicesConfirmed: summary.invoicesConfirmed,
    productsCreated: summary.productsCreated,
    unitsReceived: summary.unitsReceived,
    inventoryTotalFormatted: formatMoney(summary.inventoryTotalCrcMinor, 'CRC'),
    expenseTotalFormatted: formatMoney(summary.expenseTotalCrcMinor, 'CRC'),
    personalTotalFormatted: formatMoney(summary.personalTotalCrcMinor, 'CRC'),
  };
}

export function toImportBatchAdminDto(
  batch: ImportBatchView,
  products: readonly ImportProductOptionDto[],
): ImportBatchAdminDto {
  const productsById = new Map(products.map((product) => [product.id, product]));
  const readiness = batchReadiness(batch);
  return {
    id: batch.id,
    status: batch.status,
    sourceFilename: batch.sourceFilename,
    createdAtFormatted: dateTimeFormatter.format(batch.createdAt),
    confirmedAtFormatted: batch.confirmedAt ? dateTimeFormatter.format(batch.confirmedAt) : null,
    readiness: {
      canConfirm: readiness.canConfirm,
      blockers: readiness.blockers,
      confirmableInvoices: readiness.confirmableInvoices,
    },
    summary: batch.summary ? toSummaryDto(batch.summary) : null,
    invoices: batch.invoices.map((invoice) => toInvoiceDto(invoice, productsById)),
  };
}

export function toImportHistoryItemDto(batch: ImportBatchView): ImportHistoryItemDto {
  const computedUnits = batch.invoices.reduce(
    (total, invoice) => total + invoice.lines.reduce((sum, line) => sum + line.quantity, 0),
    0,
  );
  return {
    id: batch.id,
    status: batch.status,
    sourceFilename: batch.sourceFilename,
    createdAtFormatted: dateTimeFormatter.format(batch.createdAt),
    confirmedAtFormatted: batch.confirmedAt ? dateTimeFormatter.format(batch.confirmedAt) : null,
    invoiceCount: batch.invoices.length,
    unitsReceived: batch.summary?.unitsReceived ?? computedUnits,
    productsCreated: batch.summary?.productsCreated ?? 0,
    inventoryTotalFormatted: batch.summary
      ? formatMoney(batch.summary.inventoryTotalCrcMinor, 'CRC')
      : null,
  };
}

export function toImportProductOption(product: {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly barcode: string | null;
}): ImportProductOptionDto {
  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    barcode: product.barcode ?? '',
  };
}
