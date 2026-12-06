'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import type { BatchStatus } from '@/modules/ingestion';
import type { CatalogTaxonomyDto } from '../../catalog-dto';
import type {
  ImportBatchAdminDto,
  ImportHistoryItemDto,
  ImportProductOptionDto,
} from '../../ingestion-dto';
import {
  confirmImportBatchAction,
  discardImportBatchAction,
  uploadImportBatchAction,
  type UploadIngestionResult,
} from '../../ingestion-actions';
import { ImportInvoiceCard } from './import-invoice-card';

interface IngestionWorkspaceProps {
  readonly activeBatch: ImportBatchAdminDto | null;
  readonly history: readonly ImportHistoryItemDto[];
  readonly products: readonly ImportProductOptionDto[];
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

const BATCH_STATUS_LABEL: Record<BatchStatus, string> = {
  draft: 'Borrador',
  confirmed: 'Confirmado',
  discarded: 'Descartado',
};

const BATCH_STATUS_BADGE: Record<BatchStatus, string> = {
  draft: 'badge-warning',
  confirmed: 'badge-success',
  discarded: 'badge-neutral',
};

const UPLOAD_INITIAL_STATE: UploadIngestionResult = { ok: false, error: null };

export function IngestionWorkspace({
  activeBatch,
  history,
  products,
  collections,
  productTypes,
  brands,
}: IngestionWorkspaceProps) {
  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Importaciones</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Carga facturas de compra en Excel/CSV, revisa y resuelve cada línea agrupada por
            factura y confirma el lote para actualizar inventario, gastos y costos.
          </p>
        </div>

        <a
          href="/api/importaciones/plantilla"
          className="btn-island btn-island-soft"
          download
        >
          Descargar plantilla CSV
        </a>
      </header>

      <UploadPanel />

      {activeBatch && (
        <ActiveBatchPanel
          batch={activeBatch}
          products={products}
          collections={collections}
          productTypes={productTypes}
          brands={brands}
        />
      )}

      <HistoryPanel history={history} activeBatchId={activeBatch?.id ?? null} />
    </section>
  );
}

function UploadPanel() {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(
    uploadImportBatchAction,
    UPLOAD_INITIAL_STATE,
  );

  useEffect(() => {
    if (state.ok && state.batchId) {
      router.push(`/admin/importaciones?batch=${state.batchId}`);
    }
  }, [state.ok, state.batchId, router]);

  return (
    <div className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
      <h2 className="font-display text-xl font-semibold text-ink">Cargar archivo</h2>
      <p className="mt-1 text-xs text-muted">
        Acepta .xlsx o .csv (máx. 5 MB). Descarga la plantilla para conocer las columnas
        obligatorias y opcionales. Nada se registra en inventario hasta confirmar el lote.
      </p>

      <form action={formAction} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[240px] flex-1">
          <label htmlFor="import-file" className="block text-xs font-semibold text-muted">
            Archivo de facturas
          </label>
          <input
            id="import-file"
            name="file"
            type="file"
            accept=".csv,.xlsx"
            required
            className="input-precise mt-1 file:mr-3 file:rounded-[var(--input-radius)] file:border-0 file:bg-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-soft-fg"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="btn-island btn-island-primary disabled:opacity-60"
        >
          {isPending ? 'Leyendo archivo...' : 'Cargar y revisar'}
        </button>
      </form>

      {state.error && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
        >
          {state.error}
        </p>
      )}
    </div>
  );
}

interface ActiveBatchPanelProps {
  readonly batch: ImportBatchAdminDto;
  readonly products: readonly ImportProductOptionDto[];
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

function ActiveBatchPanel({
  batch,
  products,
  collections,
  productTypes,
  brands,
}: ActiveBatchPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = useState<'confirm' | 'discard' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy('confirm');
    setError(null);
    try {
      const result = await confirmImportBatchAction(batch.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/admin/importaciones?batch=${batch.id}`);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function discard() {
    setBusy('discard');
    setError(null);
    try {
      const result = await discardImportBatchAction(batch.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push('/admin/importaciones');
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-semibold text-ink">
                Lote · {batch.sourceFilename}
              </h2>
              <span className={`badge-semantic ${BATCH_STATUS_BADGE[batch.status]}`}>
                {BATCH_STATUS_LABEL[batch.status]}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted">
              Creado {batch.createdAtFormatted}
              {batch.confirmedAtFormatted ? ` · Confirmado ${batch.confirmedAtFormatted}` : ''} ·{' '}
              {batch.invoices.length} factura(s)
            </p>
          </div>

          {batch.status === 'draft' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={discard}
                disabled={busy !== null}
                className="btn-island btn-island-soft text-xs disabled:opacity-60"
              >
                {busy === 'discard' ? 'Descartando...' : 'Descartar lote'}
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={busy !== null || !batch.readiness.canConfirm}
                className="btn-island btn-island-primary text-xs disabled:opacity-60"
              >
                {busy === 'confirm'
                  ? 'Confirmando...'
                  : `Confirmar lote (${batch.readiness.confirmableInvoices})`}
              </button>
            </div>
          )}
        </div>

        {batch.status === 'draft' && batch.readiness.blockers.length > 0 && (
          <div className="mt-4 rounded-[var(--input-radius)] border border-warning-border bg-warning-bg px-3.5 py-2.5 text-xs text-warning-fg">
            <p className="font-semibold">
              Faltan {batch.readiness.blockers.length} pendiente(s) antes de confirmar:
            </p>
            <ul className="mt-1.5 space-y-1">
              {batch.readiness.blockers.slice(0, 8).map((blocker, index) => (
                <li key={index}>• {blocker}</li>
              ))}
            </ul>
            {batch.readiness.blockers.length > 8 && (
              <p className="mt-1 text-[11px]">
                (+{batch.readiness.blockers.length - 8} pendiente(s) más)
              </p>
            )}
          </div>
        )}

        {batch.summary && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryStat label="Facturas confirmadas" value={String(batch.summary.invoicesConfirmed)} />
            <SummaryStat label="Productos creados" value={String(batch.summary.productsCreated)} />
            <SummaryStat label="Unidades recibidas" value={String(batch.summary.unitsReceived)} />
            <SummaryStat label="Inventario (CRC)" value={batch.summary.inventoryTotalFormatted} />
            <SummaryStat label="Gastos (CRC)" value={batch.summary.expenseTotalFormatted} />
            <SummaryStat label="Personal (CRC)" value={batch.summary.personalTotalFormatted} />
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
          >
            {error}
          </p>
        )}
      </div>

      <div className="space-y-4">
        {batch.invoices.length === 0 ? (
          <p className="rounded-[var(--card-radius)] border border-border bg-surface px-4 py-6 text-center text-sm text-muted">
            Este lote no contiene facturas.
          </p>
        ) : (
          batch.invoices.map((invoice) => (
            <ImportInvoiceCard
              key={invoice.id}
              batchId={batch.id}
              batchStatus={batch.status}
              invoice={invoice}
              products={products}
              collections={collections}
              productTypes={productTypes}
              brands={brands}
            />
          ))
        )}
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="tabular-nums mt-0.5 text-sm font-semibold text-ink">{value}</p>
    </div>
  );
}

interface HistoryPanelProps {
  readonly history: readonly ImportHistoryItemDto[];
  readonly activeBatchId: string | null;
}

function HistoryPanel({ history, activeBatchId }: HistoryPanelProps) {
  return (
    <div>
      <h2 className="font-display text-xl font-semibold text-ink">Historial de importaciones</h2>
      <p className="mt-1 text-xs text-muted">
        Últimos lotes cargados. Abre uno para revisar su detalle o el resumen confirmado.
      </p>

      <div className="mt-3 overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {history.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Aún no hay importaciones. Carga tu primer archivo para comenzar.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Archivo</th>
                <th className="px-4 py-3 font-semibold">Estado</th>
                <th className="px-4 py-3 font-semibold">Facturas</th>
                <th className="px-4 py-3 font-semibold">Unidades</th>
                <th className="px-4 py-3 text-right font-semibold">Inventario</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {history.map((item) => {
                const active = item.id === activeBatchId;
                return (
                  <tr key={item.id} className={active ? 'bg-soft/60' : 'hover:bg-canvas/70'}>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/admin/importaciones?batch=${item.id}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {item.sourceFilename}
                      </Link>
                      <div className="mt-0.5 text-xs text-muted">
                        {item.createdAtFormatted}
                        {item.confirmedAtFormatted ? ` · ${item.confirmedAtFormatted}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`badge-semantic ${BATCH_STATUS_BADGE[item.status]}`}>
                        {BATCH_STATUS_LABEL[item.status]}
                      </span>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-ink">{item.invoiceCount}</td>
                    <td className="tabular-nums px-4 py-3.5 text-ink">{item.unitsReceived}</td>
                    <td className="tabular-nums px-4 py-3.5 text-right text-ink">
                      {item.inventoryTotalFormatted ?? '—'}
                      {item.productsCreated > 0 && (
                        <div className="text-[11px] text-muted">
                          {item.productsCreated} producto(s) nuevo(s)
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
