import type { ImportBatchView, ImportInvoiceView, ImportLineView } from '../types';

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

/** Pendientes que impiden confirmar una línea, calculados sobre su estado actual. */
export function lineBlockers(line: ImportLineView): string[] {
  const blockers: string[] = [];
  const label = `Fila ${line.rowNumber} (${line.productNameRaw})`;

  if (line.destination === 'operating_expense') {
    if (!line.expenseCategory) blockers.push(`${label}: indica la categoría del gasto.`);
    return blockers;
  }
  if (line.destination === 'personal') return blockers;

  if (line.matchStatus === 'needs_review') {
    blockers.push(`${label}: confirma el producto o elige otro.`);
  } else if (!line.productId) {
    const draft = line.newProductDraft;
    if (!draft) {
      blockers.push(`${label}: selecciona un producto o crea uno nuevo.`);
    } else {
      if (!draft.collectionCode) blockers.push(`${label}: indica la línea del producto nuevo.`);
      if (!SKU_PATTERN.test(draft.sku)) blockers.push(`${label}: el SKU del producto nuevo no es válido.`);
      if (draft.name.trim().length < 2) blockers.push(`${label}: el nombre del producto nuevo es muy corto.`);
    }
  }

  if (line.priceAlert && !line.alertAcknowledged) {
    blockers.push(`${label}: acepta la diferencia de precio (${line.priceAlert.message}).`);
  }
  return blockers;
}

const BLOCKING_INVOICE_CODES = new Set(['cabecera_inconsistente', 'sin_tipo_cambio']);

export function invoiceBlockers(invoice: ImportInvoiceView): string[] {
  if (invoice.status === 'excluded' || invoice.status === 'confirmed') return [];
  if (invoice.status === 'blocked_duplicate') {
    return [`Factura ${invoice.invoiceNumber}: ya fue registrada; exclúyela del lote.`];
  }
  const blockers = invoice.issues
    .filter((issue) => issue.severity === 'error' && BLOCKING_INVOICE_CODES.has(issue.code))
    .map((issue) => `Factura ${invoice.invoiceNumber}: ${issue.message}`);
  for (const line of invoice.lines) {
    blockers.push(...lineBlockers(line).map((text) => `Factura ${invoice.invoiceNumber} · ${text}`));
  }
  return blockers;
}

export interface BatchReadiness {
  readonly canConfirm: boolean;
  readonly blockers: readonly string[];
  readonly confirmableInvoices: number;
}

export function batchReadiness(batch: ImportBatchView): BatchReadiness {
  const blockers = batch.invoices.flatMap(invoiceBlockers);
  const confirmableInvoices = batch.invoices.filter((invoice) => invoice.status === 'staged').length;
  if (confirmableInvoices === 0 && blockers.length === 0) {
    blockers.push('No hay facturas por confirmar en este lote.');
  }
  return {
    canConfirm: batch.status === 'draft' && blockers.length === 0,
    blockers,
    confirmableInvoices,
  };
}
