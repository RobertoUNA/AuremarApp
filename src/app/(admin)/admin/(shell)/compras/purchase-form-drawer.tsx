'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import {
  convertMoney,
  formatMoney,
  toMinorUnits,
  type CurrencyCode,
} from '@/core/money';
import type { FormActionResult } from '../../catalog-actions';
import { recordPurchaseAction } from '../../purchases-actions';

export interface PurchasableProductOption {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly brand: string;
  readonly stockQuantity: number;
}

interface PurchaseFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly products: readonly PurchasableProductOption[];
  readonly exchangeSellRate: string;
}

interface DraftLine {
  readonly key: string;
  readonly productId: string;
  readonly quantity: string;
  readonly finalUnitCostMajor: string;
}

const initialState: FormActionResult = { ok: false, error: null };

function PurchaseFormInner({
  products,
  exchangeSellRate,
  onClose,
}: {
  readonly products: readonly PurchasableProductOption[];
  readonly exchangeSellRate: string;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(recordPurchaseAction, initialState);
  const [currency, setCurrency] = useState<CurrencyCode>('CRC');
  const [taxRateInformativeBps, setTaxRateInformativeBps] = useState<string>('NONE');
  const [lines, setLines] = useState<DraftLine[]>(() => [
    {
      key: 'line-1',
      productId: products[0]?.id ?? '',
      quantity: '1',
      finalUnitCostMajor: '',
    },
  ]);

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: `${p.name}${p.brand ? ` · ${p.brand}` : ''} (${p.sku})`,
      })),
    [products],
  );

  function updateLine(key: string, patch: Partial<DraftLine>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        productId: products[0]?.id ?? '',
        quantity: '1',
        finalUnitCostMajor: '',
      },
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  const liveTotals = useMemo(() => {
    let originalMinor = 0n;
    let crcMinor = 0n;
    let totalUnits = 0;

    for (const line of lines) {
      const qty = Number.parseInt(line.quantity, 10);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      if (!line.finalUnitCostMajor.trim()) continue;

      try {
        const unitMinor = toMinorUnits(line.finalUnitCostMajor, currency);
        if (unitMinor <= 0n) continue;
        const lineOriginal = unitMinor * BigInt(qty);
        const lineCrc = convertMoney(lineOriginal, currency, 'CRC', exchangeSellRate);
        originalMinor += lineOriginal;
        crcMinor += lineCrc;
        totalUnits += qty;
      } catch {
        // ignore incomplete decimal while typing
      }
    }

    return {
      totalUnits,
      originalFormatted: formatMoney(originalMinor, currency),
      crcFormatted: formatMoney(crcMinor, 'CRC'),
    };
  }, [lines, currency, exchangeSellRate]);

  const itemsJson = JSON.stringify(
    lines.map((line) => ({
      productId: line.productId,
      quantity: Number.parseInt(line.quantity, 10) || 0,
      finalUnitCostMajor: line.finalUnitCostMajor.trim(),
    })),
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="itemsJson" value={itemsJson} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="purchase-currency" className="block text-xs font-semibold text-muted">
            Moneda pagada
          </label>
          <div className="mt-1">
            <CustomSelect
              id="purchase-currency"
              name="currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'CRC', label: 'Colones (CRC ₡)' },
                { value: 'USD', label: 'Dólares (USD $)' },
              ]}
              ariaLabel="Moneda pagada"
            />
          </div>
        </div>

        <div>
          <label htmlFor="purchase-date" className="block text-xs font-semibold text-muted">
            Fecha de compra
          </label>
          <input
            id="purchase-date"
            name="purchaseDate"
            type="date"
            defaultValue={todayIso}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2 text-xs text-muted">
        Tipo de cambio a congelar en esta compra:{' '}
        <strong className="tabular-nums text-ink">₡{exchangeSellRate} / USD</strong>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Productos comprados
          </span>
          <button
            type="button"
            onClick={addLine}
            className="text-xs font-semibold text-primary hover:underline"
          >
            + Agregar producto
          </button>
        </div>

        {lines.map((line, index) => (
          <div
            key={line.key}
            className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">Ítem #{index + 1}</span>
              {lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeLine(line.key)}
                  className="text-xs text-danger-fg hover:underline"
                >
                  Quitar
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs text-muted">Producto terminado</label>
              <div className="mt-1">
                <CustomSelect
                  value={line.productId}
                  onChange={(val) => updateLine(line.key, { productId: val })}
                  options={productOptions}
                  placeholder="Seleccionar producto..."
                  ariaLabel={`Producto ítem ${index + 1}`}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-muted">Cantidad</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={line.quantity}
                  onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                  className="input-precise tabular-nums mt-1"
                />
              </div>

              <div>
                <label className="block text-xs text-muted">
                  Costo unitario final ({currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={line.finalUnitCostMajor}
                  onChange={(event) =>
                    updateLine(line.key, { finalUnitCostMajor: event.target.value })
                  }
                  placeholder={currency === 'CRC' ? '6500.00' : '12.50'}
                  className="input-precise tabular-nums mt-1"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="purchase-ref" className="block text-xs font-semibold text-muted">
            Comprobante / Factura (opcional)
          </label>
          <input
            id="purchase-ref"
            name="sourceDocumentRef"
            type="text"
            placeholder="Ej. FAC-00124"
            className="input-precise tabular-nums mt-1"
          />
        </div>

        <div>
          <label htmlFor="purchase-tax-info" className="block text-xs font-semibold text-muted">
            Impuesto informativo (opcional)
          </label>
          <div className="mt-1">
            <CustomSelect
              id="purchase-tax-info"
              name="taxRateInformativeBps"
              value={taxRateInformativeBps}
              onChange={setTaxRateInformativeBps}
              options={[
                { value: 'NONE', label: 'Sin desglose' },
                { value: '700', label: '7% informativo' },
                { value: '1300', label: '13% informativo' },
                { value: '0', label: '0% exento' },
              ]}
              ariaLabel="Impuesto informativo"
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="purchase-notes" className="block text-xs font-semibold text-muted">
          Notas (opcional)
        </label>
        <input
          id="purchase-notes"
          name="notes"
          type="text"
          placeholder="Ej. Compra con envío incluido en costo unitario"
          className="input-precise mt-1"
        />
      </div>

      <div className="rounded-[var(--card-radius)] border border-border bg-surface px-4 py-3 text-xs space-y-1">
        <div className="flex items-center justify-between text-muted">
          <span>Unidades a ingresar</span>
          <span className="tabular-nums font-semibold text-ink">{liveTotals.totalUnits}</span>
        </div>
        <div className="flex items-center justify-between text-muted">
          <span>Costo final pagado ({currency})</span>
          <span className="tabular-nums font-semibold text-ink">
            {liveTotals.originalFormatted}
          </span>
        </div>
        {currency === 'USD' && (
          <div className="flex items-center justify-between border-t border-border pt-1.5 font-semibold text-ink">
            <span>Equivalente congelado CRC</span>
            <span className="tabular-nums">{liveTotals.crcFormatted}</span>
          </div>
        )}
      </div>

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
        >
          {state.error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <button type="button" onClick={onClose} className="btn-island btn-island-soft">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending || products.length === 0}
          className="btn-island btn-island-primary disabled:opacity-60"
        >
          {isPending ? 'Registrando...' : 'Registrar compra'}
        </button>
      </div>
    </form>
  );
}

export function PurchaseFormDrawer({
  open,
  onClose,
  products,
  exchangeSellRate,
}: PurchaseFormDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="xl"
      title="Registrar compra"
      subtitle="Foco en costo final pagado; incrementa existencias y recalcula el costo promedio."
    >
      <PurchaseFormInner
        key={open ? 'open' : 'closed'}
        products={products}
        exchangeSellRate={exchangeSellRate}
        onClose={onClose}
      />
    </Drawer>
  );
}
