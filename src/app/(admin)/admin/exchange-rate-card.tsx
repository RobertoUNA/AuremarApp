'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import {
  refreshExchangeRateAction,
  setManualExchangeRateAction,
  type ManualRateActionState,
} from './actions';

interface ExchangeRateCardProps {
  readonly buyRate: string;
  readonly sellRate: string;
  readonly indicatorDate: string;
  readonly isManualOverride: boolean;
  readonly isStaleFallback: boolean;
  readonly syncError: string | null;
}

const initialManualState: ManualRateActionState = {
  ok: false,
  error: null,
};

function formatCompactRate(rate: string): string {
  const [whole = '0', rawFrac = ''] = rate.split('.');
  const trimmed = rawFrac.replace(/0+$/, '');
  const padded = trimmed.length <= 2 ? trimmed.padEnd(2, '0') : trimmed;
  return `${whole}.${padded}`;
}

export function ExchangeRateCard({
  buyRate,
  sellRate,
  indicatorDate,
  isManualOverride,
  isStaleFallback,
  syncError,
}: ExchangeRateCardProps) {
  const [isEditingManual, setIsEditingManual] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(syncError);
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [manualState, manualFormAction, isSavingManual] = useActionState(
    setManualExchangeRateAction,
    initialManualState,
  );

  useEffect(() => {
    if (manualState.ok && manualState.updatedAt) {
      setIsEditingManual(false);
      setRefreshError(null);
    }
  }, [manualState.ok, manualState.updatedAt]);

  useEffect(() => {
    if (!isEditingManual) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsEditingManual(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isEditingManual]);

  function handleSyncClick() {
    setRefreshError(null);
    startRefreshTransition(async () => {
      const result = await refreshExchangeRateAction();
      if (!result.ok && result.error) {
        setRefreshError(result.error);
      }
    });
  }

  return (
    <article className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Tipo de Cambio USD / CRC
            </h2>
            {isManualOverride && (
              <span className="badge-semantic badge-botanical">Manual</span>
            )}
            {isStaleFallback && (
              <span className="badge-semantic badge-warning">Sin conexión</span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <p className="tabular-nums text-2xl font-semibold text-ink">
              Compra ₡{formatCompactRate(buyRate)}
            </p>
            <p className="tabular-nums text-2xl font-semibold text-ink">
              Venta ₡{formatCompactRate(sellRate)}
            </p>
          </div>

          <p className="tabular-nums mt-2 text-xs text-muted">
            Fecha: {indicatorDate}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditingManual((open) => !open)}
            aria-expanded={isEditingManual}
            className="btn-island btn-island-soft"
          >
            {isEditingManual ? 'Cancelar' : 'Actualizar manualmente'}
          </button>

          <button
            type="button"
            onClick={handleSyncClick}
            disabled={isRefreshing}
            aria-label="Sincronizar tipo de cambio"
            className="btn-island btn-island-primary disabled:opacity-60"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
              className={isRefreshing ? 'animate-spin' : ''}
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
            <span>{isRefreshing ? 'Sincronizando...' : 'Sincronizar'}</span>
          </button>
        </div>
      </div>

      {refreshError && (
        <p
          role="alert"
          className="mt-3 rounded-[var(--input-radius)] border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg"
        >
          No se pudo actualizar desde la API externa: {refreshError}
        </p>
      )}

      {isEditingManual && (
        <form
          action={manualFormAction}
          className="mt-5 space-y-3 border-t border-border pt-5"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="manual-buy-rate" className="block text-xs font-semibold text-muted">
                Compra (CRC)
              </label>
              <input
                id="manual-buy-rate"
                name="buyRate"
                type="text"
                inputMode="decimal"
                required
                defaultValue={formatCompactRate(buyRate)}
                className="input-precise tabular-nums mt-1"
              />
            </div>

            <div>
              <label htmlFor="manual-sell-rate" className="block text-xs font-semibold text-muted">
                Venta (CRC)
              </label>
              <input
                id="manual-sell-rate"
                name="sellRate"
                type="text"
                inputMode="decimal"
                required
                defaultValue={formatCompactRate(sellRate)}
                className="input-precise tabular-nums mt-1"
              />
            </div>

            <div>
              <label htmlFor="manual-notes" className="block text-xs font-semibold text-muted">
                Nota (opcional)
              </label>
              <input
                id="manual-notes"
                name="notes"
                type="text"
                placeholder="Ej. Tipo de cambio bancario"
                className="input-precise mt-1"
              />
            </div>
          </div>

          {manualState.error && (
            <p
              role="alert"
              className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg"
            >
              {manualState.error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditingManual(false)}
              className="btn-island btn-island-soft"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSavingManual}
              className="btn-island btn-island-primary disabled:opacity-60"
            >
              {isSavingManual ? 'Guardando...' : 'Guardar tipo de cambio'}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
