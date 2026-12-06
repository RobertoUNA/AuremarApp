'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import {
  convertMoney,
  extractVatFromGross,
  formatMoney,
  STANDARD_CR_VAT_BPS,
  toMinorUnits,
  type CurrencyCode,
} from '@/core/money';
import type { PaymentMethod, SaleChannel } from '@/modules/sales/types';
import type { FormActionResult } from '../../catalog-actions';
import { recordSaleAction } from '../../sales-actions';

export interface SellableProductOption {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly brand: string;
  readonly stockQuantity: number;
  readonly defaultPriceCrcMajor: string;
  readonly defaultPriceUsdMajor: string;
}

interface SaleFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly products: readonly SellableProductOption[];
  readonly exchangeSellRate: string;
}

interface SaleDraftLine {
  readonly key: string;
  readonly productId: string;
  readonly quantity: string;
  readonly unitPriceGrossMajor: string;
}

const initialState: FormActionResult = { ok: false, error: null };

function SaleFormInner({
  products,
  exchangeSellRate,
  onClose,
}: {
  readonly products: readonly SellableProductOption[];
  readonly exchangeSellRate: string;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(recordSaleAction, initialState);
  const [currency, setCurrency] = useState<CurrencyCode>('CRC');
  const [channel, setChannel] = useState<SaleChannel>('whatsapp');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('sinpe_movil');

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  function getDefaultPrice(productId: string, curr: CurrencyCode): string {
    const prod = productById.get(productId);
    if (!prod) return '';
    return curr === 'CRC' ? prod.defaultPriceCrcMajor : prod.defaultPriceUsdMajor;
  }

  const [lines, setLines] = useState<SaleDraftLine[]>(() => {
    const first = products[0];
    return [
      {
        key: 'sale-line-1',
        productId: first?.id ?? '',
        quantity: '1',
        unitPriceGrossMajor: first ? first.defaultPriceCrcMajor : '',
      },
    ];
  });

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: p.id,
        label: `${p.name}${p.brand ? ` · ${p.brand}` : ''} (Disp: ${p.stockQuantity})`,
      })),
    [products],
  );

  function handleCurrencyChange(nextCurrency: CurrencyCode) {
    setCurrency(nextCurrency);
    setLines((prev) =>
      prev.map((line) => ({
        ...line,
        unitPriceGrossMajor: getDefaultPrice(line.productId, nextCurrency),
      })),
    );
  }

  function handleProductChange(key: string, nextProductId: string) {
    setLines((prev) =>
      prev.map((line) =>
        line.key === key
          ? {
              ...line,
              productId: nextProductId,
              unitPriceGrossMajor: getDefaultPrice(nextProductId, currency),
            }
          : line,
      ),
    );
  }

  function updateLine(key: string, patch: Partial<SaleDraftLine>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function addLine() {
    const first = products[0];
    setLines((prev) => [
      ...prev,
      {
        key: `sale-line-${Date.now()}-${prev.length + 1}`,
        productId: first?.id ?? '',
        quantity: '1',
        unitPriceGrossMajor: first ? getDefaultPrice(first.id, currency) : '',
      },
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  const totals = useMemo(() => {
    let netMinor = 0n;
    let vatMinor = 0n;
    let grossMinor = 0n;

    for (const line of lines) {
      const qty = Number.parseInt(line.quantity, 10);
      if (!Number.isFinite(qty) || qty <= 0 || !line.unitPriceGrossMajor.trim()) continue;

      try {
        const unitMinor = toMinorUnits(line.unitPriceGrossMajor, currency);
        if (unitMinor <= 0n) continue;
        const lineGross = unitMinor * BigInt(qty);
        const breakdown = extractVatFromGross(lineGross, currency, STANDARD_CR_VAT_BPS);
        netMinor += breakdown.netMinor;
        vatMinor += breakdown.vatMinor;
        grossMinor += breakdown.grossMinor;
      } catch {
        // ignore typing
      }
    }

    const altCurrency: CurrencyCode = currency === 'CRC' ? 'USD' : 'CRC';
    const altGross = convertMoney(grossMinor, currency, altCurrency, exchangeSellRate);

    return {
      net: formatMoney(netMinor, currency),
      vat: formatMoney(vatMinor, currency),
      gross: formatMoney(grossMinor, currency),
      altGross: formatMoney(altGross, altCurrency),
    };
  }, [lines, currency, exchangeSellRate]);

  const itemsJson = JSON.stringify(
    lines.map((line) => ({
      productId: line.productId,
      quantity: Number.parseInt(line.quantity, 10) || 0,
      unitPriceGrossMajor: line.unitPriceGrossMajor.trim(),
    })),
  );

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="itemsJson" value={itemsJson} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sale-channel" className="block text-xs font-semibold text-muted">
            Canal de venta
          </label>
          <div className="mt-1">
            <CustomSelect
              id="sale-channel"
              name="channel"
              value={channel}
              onChange={(val) => setChannel(val as SaleChannel)}
              options={[
                { value: 'whatsapp', label: 'WhatsApp' },
                { value: 'instagram', label: 'Instagram' },
                { value: 'in_person', label: 'Entrega personal' },
                { value: 'fair', label: 'Feria / Evento' },
              ]}
              ariaLabel="Canal de venta"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sale-payment" className="block text-xs font-semibold text-muted">
            Método de pago
          </label>
          <div className="mt-1">
            <CustomSelect
              id="sale-payment"
              name="paymentMethod"
              value={paymentMethod}
              onChange={(val) => setPaymentMethod(val as PaymentMethod)}
              options={[
                { value: 'sinpe_movil', label: 'SINPE Móvil' },
                { value: 'bank_transfer', label: 'Transferencia' },
                { value: 'cash', label: 'Efectivo' },
                { value: 'card', label: 'Tarjeta' },
              ]}
              ariaLabel="Método de pago"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sale-currency" className="block text-xs font-semibold text-muted">
            Moneda de cobro
          </label>
          <div className="mt-1">
            <CustomSelect
              id="sale-currency"
              name="currency"
              value={currency}
              onChange={(val) => handleCurrencyChange(val as CurrencyCode)}
              options={[
                { value: 'CRC', label: 'Colones (CRC ₡)' },
                { value: 'USD', label: 'Dólares (USD $)' },
              ]}
              ariaLabel="Moneda de cobro"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sale-date" className="block text-xs font-semibold text-muted">
            Fecha de venta
          </label>
          <input
            id="sale-date"
            name="saleDate"
            type="date"
            defaultValue={todayIso}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">
            Productos vendidos (IVA 13% incluido)
          </span>
          <button
            type="button"
            onClick={addLine}
            className="text-xs font-semibold text-primary hover:underline"
          >
            + Agregar producto
          </button>
        </div>

        {lines.map((line, index) => {
          const selectedProd = productById.get(line.productId);
          return (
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
                <label className="block text-xs text-muted">Producto</label>
                <div className="mt-1">
                  <CustomSelect
                    value={line.productId}
                    onChange={(val) => handleProductChange(line.key, val)}
                    options={productOptions}
                    placeholder="Seleccionar producto..."
                    ariaLabel={`Producto venta ${index + 1}`}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-muted">
                    Cantidad{selectedProd ? ` (máx. ${selectedProd.stockQuantity})` : ''}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedProd?.stockQuantity ?? undefined}
                    step={1}
                    required
                    value={line.quantity}
                    onChange={(event) => updateLine(line.key, { quantity: event.target.value })}
                    className="input-precise tabular-nums mt-1"
                  />
                </div>

                <div>
                  <label className="block text-xs text-muted">
                    Precio unitario ({currency})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={line.unitPriceGrossMajor}
                    onChange={(event) =>
                      updateLine(line.key, { unitPriceGrossMajor: event.target.value })
                    }
                    className="input-precise tabular-nums mt-1"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sale-customer" className="block text-xs font-semibold text-muted">
            Cliente (opcional)
          </label>
          <input
            id="sale-customer"
            name="customerName"
            type="text"
            placeholder="Nombre o @usuario"
            className="input-precise mt-1"
          />
        </div>

        <div>
          <label htmlFor="sale-ref" className="block text-xs font-semibold text-muted">
            Ref. SINPE / Comprobante (opcional)
          </label>
          <input
            id="sale-ref"
            name="paymentReference"
            type="text"
            placeholder="Ej. 20261205-8841"
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      <div>
        <label htmlFor="sale-notes" className="block text-xs font-semibold text-muted">
          Notas (opcional)
        </label>
        <input
          id="sale-notes"
          name="notes"
          type="text"
          placeholder="Detalle de entrega o empaque"
          className="input-precise mt-1"
        />
      </div>

      <div className="rounded-[var(--card-radius)] border border-border bg-surface px-4 py-3 text-xs space-y-1">
        <div className="flex items-center justify-between text-muted">
          <span>Subtotal neto</span>
          <span className="tabular-nums">{totals.net}</span>
        </div>
        <div className="flex items-center justify-between text-muted">
          <span>IVA 13%</span>
          <span className="tabular-nums">{totals.vat}</span>
        </div>
        <div className="flex items-center justify-between border-t border-border pt-1.5 font-semibold text-ink">
          <span>Total cobrado</span>
          <span className="tabular-nums">
            {totals.gross} ({totals.altGross})
          </span>
        </div>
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
          {isPending ? 'Registrando...' : 'Registrar venta'}
        </button>
      </div>
    </form>
  );
}

export function SaleFormDrawer({
  open,
  onClose,
  products,
  exchangeSellRate,
}: SaleFormDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="xl"
      title="Registrar venta"
      subtitle="Descuenta existencias automáticamente y congela tipo de cambio e IVA 13%."
    >
      <SaleFormInner
        key={open ? 'open' : 'closed'}
        products={products}
        exchangeSellRate={exchangeSellRate}
        onClose={onClose}
      />
    </Drawer>
  );
}
