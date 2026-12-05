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
import type { ExpenseCategory } from '@/modules/expenses/types';
import type { PaymentMethod } from '@/modules/sales/types';
import type { FormActionResult } from '../../catalog-actions';
import { recordExpenseAction } from '../../expenses-actions';

interface ExpenseFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly exchangeSellRate: string;
}

const initialState: FormActionResult = { ok: false, error: null };

function ExpenseFormInner({
  exchangeSellRate,
  onClose,
}: {
  readonly exchangeSellRate: string;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(recordExpenseAction, initialState);
  const [category, setCategory] = useState<ExpenseCategory>('packaging');
  const [currency, setCurrency] = useState<CurrencyCode>('CRC');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('sinpe_movil');
  const [amountMajor, setAmountMajor] = useState('');

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const crcPreview = useMemo(() => {
    if (!amountMajor.trim() || currency !== 'USD') return null;
    try {
      const minor = toMinorUnits(amountMajor, 'USD');
      if (minor <= 0n) return null;
      return formatMoney(convertMoney(minor, 'USD', 'CRC', exchangeSellRate), 'CRC');
    } catch {
      return null;
    }
  }, [amountMajor, currency, exchangeSellRate]);

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="exp-category" className="block text-xs font-semibold text-muted">
          Categoría de gasto
        </label>
        <div className="mt-1">
          <CustomSelect
            id="exp-category"
            name="category"
            value={category}
            onChange={(val) => setCategory(val as ExpenseCategory)}
            options={[
              { value: 'packaging', label: 'Empaques / Papelería de unboxing' },
              { value: 'shipping', label: 'Envíos (Correos de CR / mensajería)' },
              { value: 'marketing', label: 'Pauta / Marketing digital' },
              { value: 'platform', label: 'Plataforma / Dominio / Herramientas' },
      { value: 'royalties', label: 'Regalías' },
              { value: 'other', label: 'Otros gastos operativos' },
            ]}
            ariaLabel="Categoría de gasto"
          />
        </div>
      </div>

      <div>
        <label htmlFor="exp-desc" className="block text-xs font-semibold text-muted">
          Descripción
        </label>
        <input
          id="exp-desc"
          name="description"
          type="text"
          required
          minLength={3}
          placeholder="Ej. Cajas rígidas + papel seda + stickers"
          className="input-precise mt-1"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exp-currency" className="block text-xs font-semibold text-muted">
            Moneda
          </label>
          <div className="mt-1">
            <CustomSelect
              id="exp-currency"
              name="currency"
              value={currency}
              onChange={(val) => setCurrency(val as CurrencyCode)}
              options={[
                { value: 'CRC', label: 'Colones (CRC ₡)' },
                { value: 'USD', label: 'Dólares (USD $)' },
              ]}
              ariaLabel="Moneda del gasto"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-amount" className="block text-xs font-semibold text-muted">
            Monto ({currency})
          </label>
          <input
            id="exp-amount"
            name="amountMajor"
            type="text"
            inputMode="decimal"
            required
            value={amountMajor}
            onChange={(event) => setAmountMajor(event.target.value)}
            placeholder={currency === 'CRC' ? '15000.00' : '25.00'}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      {crcPreview && (
        <p className="tabular-nums rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2 text-xs text-muted">
          Equivalente congelado a ₡{exchangeSellRate}:{' '}
          <strong className="text-ink">{crcPreview}</strong>
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exp-payment" className="block text-xs font-semibold text-muted">
            Método de pago
          </label>
          <div className="mt-1">
            <CustomSelect
              id="exp-payment"
              name="paymentMethod"
              value={paymentMethod}
              onChange={(val) => setPaymentMethod(val as PaymentMethod)}
              options={[
                { value: 'sinpe_movil', label: 'SINPE Móvil' },
                { value: 'bank_transfer', label: 'Transferencia' },
                { value: 'card', label: 'Tarjeta' },
                { value: 'cash', label: 'Efectivo' },
              ]}
              ariaLabel="Método de pago"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-date" className="block text-xs font-semibold text-muted">
            Fecha
          </label>
          <input
            id="exp-date"
            name="expenseDate"
            type="date"
            defaultValue={todayIso}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      <div>
        <label htmlFor="exp-ref" className="block text-xs font-semibold text-muted">
          Comprobante / Factura (opcional)
        </label>
        <input
          id="exp-ref"
          name="receiptRef"
          type="text"
          placeholder="Ej. Correos CR #8821"
          className="input-precise tabular-nums mt-1"
        />
      </div>

      <div>
        <label htmlFor="exp-notes" className="block text-xs font-semibold text-muted">
          Notas (opcional)
        </label>
        <input
          id="exp-notes"
          name="notes"
          type="text"
          placeholder="Detalle adicional"
          className="input-precise mt-1"
        />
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
          disabled={isPending}
          className="btn-island btn-island-primary disabled:opacity-60"
        >
          {isPending ? 'Guardando...' : 'Registrar gasto'}
        </button>
      </div>
    </form>
  );
}

export function ExpenseFormDrawer({
  open,
  onClose,
  exchangeSellRate,
}: ExpenseFormDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Registrar gasto operativo"
      subtitle="Empaques, envíos, pauta o costos operativos con tipo de cambio congelado."
    >
      <ExpenseFormInner
        key={open ? 'open' : 'closed'}
        exchangeSellRate={exchangeSellRate}
        onClose={onClose}
      />
    </Drawer>
  );
}
