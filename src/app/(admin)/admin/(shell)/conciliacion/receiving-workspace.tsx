'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { BarcodeScannerModal } from '@/components/ui/barcode-scanner-modal';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import type { ReceivingLineResolution } from '@/modules/receiving';
import type { ImportProductOptionDto } from '../../ingestion-dto';
import {
  cancelReceivingCountAction,
  closeReceivingCountAction,
  openReceivingCountAction,
  recordReceivingScanAction,
  setReceivingLineQtyAction,
  setReceivingLineResolutionAction,
} from '../../receiving-actions';
import type {
  PurchaseScopeOptionDto,
  ReceivingCountDto,
  ReceivingLineDto,
} from '../../receiving-dto';

interface ReceivingWorkspaceProps {
  readonly activeCount: ReceivingCountDto | null;
  readonly history: readonly ReceivingCountDto[];
  readonly purchases: readonly PurchaseScopeOptionDto[];
  readonly products: readonly ImportProductOptionDto[];
}

type LineFilter = 'all' | 'shortage' | 'surplus' | 'matched';

const STATUS_BADGE = {
  open: { label: 'En conteo', className: 'badge-warning' },
  closed: { label: 'Cerrada', className: 'badge-success' },
  cancelled: { label: 'Cancelada', className: 'badge-neutral' },
} as const;

const KIND_BADGE = {
  matched: { label: 'Coincide', className: 'badge-success' },
  shortage: { label: 'Faltante', className: 'badge-warning' },
  surplus: { label: 'Sobrante', className: 'badge-danger' },
} as const;

export function ReceivingWorkspace({
  activeCount,
  history,
  purchases,
  products,
}: ReceivingWorkspaceProps) {
  const router = useRouter();
  const [newModalOpen, setNewModalOpen] = useState(false);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Conciliación física</h1>
          <p className="mt-1 text-sm text-muted">
            Verifica con tu celular o escáner que las unidades recibidas coincidan con tus compras
            registradas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setNewModalOpen(true)}
          disabled={purchases.length === 0}
          className="btn-island btn-island-primary disabled:opacity-50"
        >
          + Nueva conciliación
        </button>
      </header>

      {purchases.length === 0 && (
        <div
          role="status"
          className="rounded-[var(--card-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
        >
          Primero registra o importa al menos una compra en{' '}
          <Link href="/admin/compras" className="font-semibold underline">
            Compras
          </Link>{' '}
          o{' '}
          <Link href="/admin/importaciones" className="font-semibold underline">
            Importaciones
          </Link>
          .
        </div>
      )}

      {activeCount ? (
        <ActiveCountPanel count={activeCount} products={products} />
      ) : (
        purchases.length > 0 && (
          <div className="rounded-[var(--card-radius)] border border-border bg-surface px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Ninguna conciliación abierta
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Abre una conciliación eligiendo una compra individual o un lote completo de facturas y
              escanea los productos con la cámara de tu celular.
            </p>
            <button
              type="button"
              onClick={() => setNewModalOpen(true)}
              className="btn-island btn-island-primary mt-5"
            >
              + Iniciar conciliación física
            </button>
          </div>
        )
      )}

      {/* Historial de conciliaciones */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
            Historial de conciliaciones
          </h2>
          <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="px-4 py-3 font-semibold">Conciliación</th>
                  <th className="px-4 py-3 font-semibold">Compras</th>
                  <th className="px-4 py-3 font-semibold">Recibido / Esperado</th>
                  <th className="px-4 py-3 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((item) => {
                  const badge = STATUS_BADGE[item.status];
                  const isSelected = activeCount?.id === item.id;
                  return (
                    <tr
                      key={item.id}
                      onClick={() => router.push(`/admin/conciliacion?count=${item.id}`)}
                      className={`cursor-pointer transition-colors hover:bg-admin-bg/70 ${
                        isSelected ? 'bg-admin-bg/60' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{item.title}</p>
                        <p className="tabular-nums text-xs text-muted">{item.createdAtFormatted}</p>
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-muted">
                        {item.purchaseCount} compra(s)
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs font-semibold text-ink">
                        {item.totalReceived} / {item.totalExpected} uds.
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge-semantic ${badge.className}`}>{badge.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <NewCountModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        purchases={purchases}
      />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Modal para abrir una nueva conciliación (1 o varias compras)
// ---------------------------------------------------------------------------

function NewCountModal({
  open,
  onClose,
  purchases,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly purchases: readonly PurchaseScopeOptionDto[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function togglePurchase(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (selectedIds.length === 0) {
      setError('Selecciona al menos una compra.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const autoTitle =
        title.trim() ||
        (selectedIds.length === 1
          ? `Recepción ${purchases.find((p) => p.id === selectedIds[0])?.label ?? ''}`
          : `Lote de ${selectedIds.length} compras`);
      const res = await openReceivingCountAction({
        title: autoTitle,
        purchaseIds: selectedIds,
        notes: notes.trim() || null,
      });
      if (!res.ok || !res.countId) {
        setError(res.error ?? 'No se pudo iniciar la conciliación.');
        return;
      }
      setTitle('');
      setSelectedIds([]);
      setNotes('');
      onClose();
      router.push(`/admin/conciliacion?count=${res.countId}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="Nueva conciliación física"
      subtitle="Elige una compra individual o agrupa varias facturas del mismo lote."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rc-title" className="block text-xs font-semibold text-muted">
              Nombre del conteo (opcional)
            </label>
            <input
              id="rc-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Lote diciembre o Factura 1"
              className="input-precise mt-1"
            />
          </div>
          <div>
            <label htmlFor="rc-notes" className="block text-xs font-semibold text-muted">
              Notas (opcional)
            </label>
            <input
              id="rc-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Caja grande traída del exterior"
              className="input-precise mt-1"
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-muted">
            Compras a conciliar ({selectedIds.length} seleccionada(s))
          </p>
          <ul className="mt-2 max-h-64 divide-y divide-border overflow-y-auto rounded-[var(--card-radius)] border border-border bg-admin-bg">
            {purchases.map((purchase) => {
              const checked = selectedIds.includes(purchase.id);
              return (
                <li key={purchase.id}>
                  <label className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-surface/70">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePurchase(purchase.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span>
                        <strong className="text-ink">{purchase.label}</strong>
                        <span className="ml-2 text-muted">{purchase.dateFormatted}</span>
                      </span>
                    </span>
                    <span className="tabular-nums text-muted">
                      {purchase.totalUnits} uds. · {purchase.itemCount} prod.
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        {error && (
          <p role="alert" className="text-xs font-medium text-danger-fg">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="btn-island btn-island-soft">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || selectedIds.length === 0}
            className="btn-island btn-island-primary disabled:opacity-60"
          >
            {busy ? 'Abriendo...' : 'Abrir conteo'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Panel de conteo activo (móvil-first: cámara + código + búsqueda + discrepancias)
// ---------------------------------------------------------------------------

function ActiveCountPanel({
  count,
  products,
}: {
  readonly count: ReceivingCountDto;
  readonly products: readonly ImportProductOptionDto[];
}) {
  const router = useRouter();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [manualProductId, setManualProductId] = useState('');
  const [filter, setFilter] = useState<LineFilter>('all');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isOpen = count.status === 'open';
  const progressPct =
    count.totalExpected > 0
      ? Math.min(100, Math.round((count.totalReceived / count.totalExpected) * 100))
      : 0;

  const filteredLines = useMemo(() => {
    if (filter === 'all') return count.lines;
    return count.lines.filter((line) => line.kind === filter);
  }, [count.lines, filter]);

  const productOptions = useMemo(
    () => [
      { value: '', label: 'Buscar producto por nombre o SKU...' },
      ...products.map((p) => ({
        value: p.id,
        label: `${p.name} (${p.sku})${p.barcode ? ` · ${p.barcode}` : ''}`,
      })),
    ],
    [products],
  );

  async function handleBarcodeScan(code: string) {
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    try {
      const res = await recordReceivingScanAction({ countId: count.id, barcode: trimmed });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFeedback(res.message ?? `Escaneado ${trimmed}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleManualProduct() {
    if (!manualProductId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await recordReceivingScanAction({
        countId: count.id,
        productId: manualProductId,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFeedback(res.message ?? 'Unidad agregada');
      setManualProductId('');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleClose() {
    setBusy(true);
    setError(null);
    try {
      const res = await closeReceivingCountAction(count.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFeedback(res.message ?? 'Conciliación cerrada.');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await cancelReceivingCountAction(count.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const badge = STATUS_BADGE[count.status];

  return (
    <div className="space-y-5 rounded-[var(--card-radius)] border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-semibold text-ink">{count.title}</h2>
            <span className={`badge-semantic ${badge.className}`}>{badge.label}</span>
          </div>
          <p className="mt-1 text-xs text-muted">
            {count.purchaseCount} compra(s) · Iniciada {count.createdAtFormatted}
            {count.notes ? ` · ${count.notes}` : ''}
          </p>
        </div>

        {isOpen && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={busy}
              className="btn-island btn-island-soft text-xs disabled:opacity-60"
            >
              Cancelar conteo
            </button>
            <button
              type="button"
              onClick={() => void handleClose()}
              disabled={busy || count.unresolvedDiscrepancies > 0}
              className="btn-island btn-island-primary text-xs disabled:opacity-50"
            >
              {count.unresolvedDiscrepancies > 0
                ? `Resuelve ${count.unresolvedDiscrepancies} diferencia(s)`
                : 'Cerrar conciliación'}
            </button>
          </div>
        )}
      </div>

      {/* Barra de progreso */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted">Progreso del conteo físico</span>
          <span className="tabular-nums font-semibold text-ink">
            {count.totalReceived} / {count.totalExpected} unidades ({progressPct}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-admin-bg">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${progressPct}%`,
              backgroundColor:
                count.totalReceived === count.totalExpected
                  ? 'var(--color-success-fg)'
                  : 'var(--color-primary)',
            }}
          />
        </div>
      </div>

      {/* Controles de escaneo móvil-first */}
      {isOpen && (
        <div className="grid gap-3 rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 lg:grid-cols-[auto_1fr_1fr]">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="btn-island btn-island-primary inline-flex items-center justify-center gap-2 py-3 text-sm"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
              <path d="M7 12h10" />
            </svg>
            <span>Escanear con cámara</span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleBarcodeScan(barcodeInput);
              setBarcodeInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              inputMode="numeric"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Código de barras (o lector USB + Enter)..."
              aria-label="Código de barras"
              disabled={busy}
              className="input-precise tabular-nums flex-1"
            />
            <button
              type="submit"
              disabled={busy || !barcodeInput.trim()}
              className="btn-island btn-island-soft px-3.5 text-xs disabled:opacity-50"
            >
              +1
            </button>
          </form>

          <div className="flex gap-2">
            <div className="flex-1 min-w-0">
              <CustomSelect
                value={manualProductId}
                onChange={setManualProductId}
                options={productOptions}
                disabled={busy}
                ariaLabel="Sumar producto manualmente"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleManualProduct()}
              disabled={busy || !manualProductId}
              className="btn-island btn-island-soft px-3.5 text-xs disabled:opacity-50"
            >
              Sumar
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className="rounded-[var(--input-radius)] border border-success-border bg-success-bg px-3 py-2 text-xs font-medium text-success-fg"
        >
          ✓ {feedback}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3 py-2 text-xs font-medium text-danger-fg"
        >
          {error}
        </p>
      )}

      {/* Filtros de estado */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            { key: 'all', label: `Todas (${count.lines.length})` },
            {
              key: 'shortage',
              label: `Faltantes (${count.lines.filter((l) => l.kind === 'shortage').length})`,
            },
            {
              key: 'surplus',
              label: `Sobrantes (${count.lines.filter((l) => l.kind === 'surplus').length})`,
            },
            {
              key: 'matched',
              label: `Coinciden (${count.lines.filter((l) => l.kind === 'matched').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`btn-island px-3 py-1 text-xs ${
              filter === tab.key ? 'btn-island-primary' : 'btn-island-soft'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Lista de productos del conteo */}
      <div className="space-y-2.5">
        {filteredLines.map((line) => (
          <ReceivingLineRow
            key={line.id}
            countId={count.id}
            line={line}
            editable={isOpen}
            onError={setError}
          />
        ))}
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleBarcodeScan(code)}
        lastFeedback={feedback}
      />
    </div>
  );
}

function ReceivingLineRow({
  countId,
  line,
  editable,
  onError,
}: {
  readonly countId: string;
  readonly line: ReceivingLineDto;
  readonly editable: boolean;
  readonly onError: (msg: string | null) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function changeQty(nextQty: number) {
    if (nextQty < 0) return;
    setBusy(true);
    onError(null);
    try {
      const res = await setReceivingLineQtyAction(countId, line.id, nextQty);
      if (!res.ok) onError(res.error);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function changeResolution(value: string) {
    if (!value) return;
    setBusy(true);
    onError(null);
    try {
      const res = await setReceivingLineResolutionAction(
        countId,
        line.id,
        value as Exclude<ReceivingLineResolution, 'pending' | 'matched'>,
      );
      if (!res.ok) onError(res.error);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const badge = KIND_BADGE[line.kind];
  const resolutionOptions = [
    { value: '', label: 'Elegir resolución...' },
    ...(line.productId
      ? [
          {
            value: 'adjust_stock',
            label:
              line.delta < 0
                ? `Ajustar inventario (${line.delta} uds.)`
                : `Ingresar sobrante al inventario (+${line.delta} uds.)`,
          },
        ]
      : []),
    { value: 'ignore_personal', label: 'Uso personal / ignorar (sin ajustar stock)' },
    { value: 'leave_pending', label: 'Dejar pendiente para revisar después' },
  ];

  return (
    <article className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-border bg-admin-bg px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold text-ink">{line.productName}</p>
          <span className={`badge-semantic ${badge.className}`}>{badge.label}</span>
        </div>
        <p className="tabular-nums mt-0.5 text-xs text-muted">
          {line.productSku ? `SKU ${line.productSku}` : 'Sin SKU'} ·{' '}
          {line.barcode ? `Código ${line.barcode}` : 'Sin código de barras'} · Esperado:{' '}
          <strong className="text-ink">{line.expectedQty}</strong>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Controles +/- grandes para móvil */}
        <div className="inline-flex items-center gap-1.5 rounded-[var(--btn-radius)] border border-border bg-surface px-1.5 py-1">
          <button
            type="button"
            disabled={!editable || busy || line.receivedQty <= 0}
            onClick={() => void changeQty(line.receivedQty - 1)}
            aria-label={`Restar unidad a ${line.productName}`}
            className="btn-island btn-island-soft h-8 w-8 p-0 text-sm disabled:opacity-40"
          >
            −
          </button>
          <span className="tabular-nums min-w-[3.5rem] text-center text-sm font-semibold text-ink">
            {line.receivedQty} / {line.expectedQty}
          </span>
          <button
            type="button"
            disabled={!editable || busy}
            onClick={() => void changeQty(line.receivedQty + 1)}
            aria-label={`Sumar unidad a ${line.productName}`}
            className="btn-island btn-island-soft h-8 w-8 p-0 text-sm disabled:opacity-40"
          >
            +
          </button>
        </div>

        {line.delta !== 0 && (
          <div className="min-w-[230px]">
            <CustomSelect
              value={line.resolution === 'pending' ? '' : line.resolution}
              onChange={(val) => void changeResolution(val)}
              options={resolutionOptions}
              disabled={!editable || busy}
              ariaLabel={`Resolución para ${line.productName}`}
            />
          </div>
        )}
      </div>
    </article>
  );
}
