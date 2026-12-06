'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { CustomSelect } from '@/components/ui/custom-select';
import type { BatchStatus, InvoiceViewStatus } from '@/modules/ingestion';
import type { CatalogTaxonomyDto } from '../../catalog-dto';
import type { ImportInvoiceAdminDto, ImportProductOptionDto } from '../../ingestion-dto';
import {
  setImportInvoiceExcludedAction,
  updateImportInvoiceHeaderAction,
} from '../../ingestion-actions';
import { ImportLineCard } from './import-line-card';

const STATUS_LABEL: Record<InvoiceViewStatus, string> = {
  staged: 'Pendiente',
  blocked_duplicate: 'Duplicada',
  excluded: 'Excluida',
  confirmed: 'Confirmada',
};

const STATUS_BADGE: Record<InvoiceViewStatus, string> = {
  staged: 'badge-neutral',
  blocked_duplicate: 'badge-danger',
  excluded: 'badge-neutral',
  confirmed: 'badge-success',
};

interface ImportInvoiceCardProps {
  readonly batchId: string;
  readonly batchStatus: BatchStatus;
  readonly invoice: ImportInvoiceAdminDto;
  readonly products: readonly ImportProductOptionDto[];
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

export function ImportInvoiceCard({
  batchId,
  batchStatus,
  invoice,
  products,
  collections,
  productTypes,
  brands,
}: ImportInvoiceCardProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingHeader, setEditingHeader] = useState(false);
  const [currency, setCurrency] = useState<'CRC' | 'USD'>(invoice.currency);
  const [exchangeRate, setExchangeRate] = useState(invoice.exchangeRateUsed);

  const isDraft = batchStatus === 'draft';
  const canToggleExclude = isDraft && invoice.status !== 'confirmed';
  const canEditHeader = isDraft && invoice.status !== 'confirmed';
  const linesEditable = isDraft && invoice.status === 'staged';

  function toggleHeaderEditor() {
    setError(null);
    if (!editingHeader) {
      setCurrency(invoice.currency);
      setExchangeRate(invoice.exchangeRateUsed);
    }
    setEditingHeader(!editingHeader);
  }

  function changeCurrency(value: 'CRC' | 'USD') {
    setCurrency(value);
    if (value === 'CRC') {
      setExchangeRate('1.0000');
    } else if (exchangeRate.trim() === '' || exchangeRate.trim() === '1.0000') {
      setExchangeRate('');
    }
  }

  async function submitHeader(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await updateImportInvoiceHeaderAction(batchId, invoice.id, {
        invoiceNumber: String(form.get('invoiceNumber') ?? ''),
        invoiceDate: String(form.get('invoiceDate') ?? ''),
        supplierName: String(form.get('supplierName') ?? ''),
        currency,
        exchangeRateUsed: String(form.get('exchangeRateUsed') ?? ''),
        declaredTotalMajor: String(form.get('declaredTotalMajor') ?? ''),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setEditingHeader(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleExcluded() {
    setBusy(true);
    setError(null);
    try {
      const result = await setImportInvoiceExcludedAction(
        batchId,
        invoice.id,
        invoice.status !== 'excluded',
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-[var(--card-radius)] border border-border bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-lg font-semibold text-ink">
              {/^factura\b/i.test(invoice.invoiceNumber)
                ? invoice.invoiceNumber
                : `Factura ${invoice.invoiceNumber}`}
            </h3>
            <span className={`badge-semantic ${STATUS_BADGE[invoice.status]}`}>
              {STATUS_LABEL[invoice.status]}
            </span>
            <span className="badge-semantic badge-neutral">{invoice.currency}</span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {invoice.invoiceDateFormatted}
            {invoice.supplierName ? ` · ${invoice.supplierName}` : ''} · {invoice.lineCount} línea(s)
            · {invoice.units} unidad(es)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <p className="tabular-nums text-sm font-semibold text-ink">
              {invoice.computedTotalFormatted}
            </p>
            <p className="tabular-nums text-[11px] text-muted">
              {invoice.currency === 'USD' ? `${invoice.computedTotalCrcFormatted} · ` : ''}
              TC ₡{invoice.exchangeRateUsed}
            </p>
            {invoice.declaredTotalFormatted && (
              <p className="tabular-nums text-[11px] text-muted">
                Declarado: {invoice.declaredTotalFormatted}
              </p>
            )}
          </div>

          {canToggleExclude && (
            <button
              type="button"
              onClick={toggleExcluded}
              disabled={busy}
              className="btn-island btn-island-soft px-3 py-1.5 text-xs disabled:opacity-60"
            >
              {busy
                ? 'Guardando...'
                : invoice.status === 'excluded'
                  ? 'Incluir en el lote'
                  : 'Excluir factura'}
            </button>
          )}

          {canEditHeader && (
            <button
              type="button"
              onClick={toggleHeaderEditor}
              disabled={busy}
              className="btn-island btn-island-soft px-3 py-1.5 text-xs disabled:opacity-60"
            >
              {editingHeader ? 'Cerrar edición' : 'Editar cabecera'}
            </button>
          )}
        </div>
      </header>

      {editingHeader && (
        <form
          onSubmit={submitHeader}
          className="grid gap-3 border-b border-border px-4 py-3.5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className="block text-xs font-semibold text-muted">Número de factura</label>
            <input
              name="invoiceNumber"
              defaultValue={invoice.invoiceNumber}
              disabled={busy}
              className="input-precise mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted">Fecha</label>
            <input
              type="date"
              name="invoiceDate"
              defaultValue={invoice.invoiceDateInput}
              disabled={busy}
              className="input-precise mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted">Proveedor</label>
            <input
              name="supplierName"
              defaultValue={invoice.supplierName}
              disabled={busy}
              className="input-precise mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted">Moneda</label>
            <div className="mt-1">
              <CustomSelect
                value={currency}
                onChange={(value) => changeCurrency(value as 'CRC' | 'USD')}
                options={[
                  { value: 'CRC', label: 'CRC · ₡' },
                  { value: 'USD', label: 'USD · $' },
                ]}
                disabled={busy}
                ariaLabel="Moneda de la factura"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted">Tipo de cambio (₡ por $)</label>
            <input
              name="exchangeRateUsed"
              value={exchangeRate}
              onChange={(event) => setExchangeRate(event.target.value)}
              disabled={busy || currency === 'CRC'}
              inputMode="decimal"
              className="input-precise tabular-nums mt-1"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-muted">
              Total declarado ({currency})
            </label>
            <input
              name="declaredTotalMajor"
              defaultValue={invoice.declaredTotalMajor}
              disabled={busy}
              inputMode="decimal"
              placeholder="Opcional"
              className="input-precise tabular-nums mt-1"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs font-medium text-danger-fg sm:col-span-2 lg:col-span-3">
              {error}
            </p>
          )}
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
            <button
              type="submit"
              disabled={busy}
              className="btn-island btn-island-primary px-3.5 py-2 text-xs disabled:opacity-60"
            >
              {busy ? 'Guardando...' : 'Guardar cabecera'}
            </button>
            <button
              type="button"
              onClick={toggleHeaderEditor}
              disabled={busy}
              className="btn-island btn-island-soft px-3.5 py-2 text-xs disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {(invoice.issues.length > 0 || invoice.blockers.length > 0) && (
        <div className="border-b border-border px-4 py-2.5 text-xs">
          {invoice.issues.map((issue, index) => (
            <p
              key={`${issue.code}-${index}`}
              className={issue.severity === 'error' ? 'text-danger-fg' : 'text-warning-fg'}
            >
              {issue.severity === 'error' ? '✕' : '⚠'} {issue.message}
            </p>
          ))}
          {invoice.blockers.map((blocker, index) => (
            <p key={`blocker-${index}`} className="text-muted">
              • {blocker}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-3 px-4 py-3.5">
        {invoice.lines.map((line) => (
          <ImportLineCard
            key={line.id}
            batchId={batchId}
            line={line}
            editable={linesEditable}
            products={products}
            collections={collections}
            productTypes={productTypes}
            brands={brands}
          />
        ))}
      </div>

      {!editingHeader && error && (
        <p role="alert" className="px-4 pb-3 text-xs font-medium text-danger-fg">
          {error}
        </p>
      )}
    </article>
  );
}
