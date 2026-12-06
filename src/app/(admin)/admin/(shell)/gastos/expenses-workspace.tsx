'use client';

import { useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import type { ExpenseAdminDto, ExpensesSummaryDto } from '../../expenses-dto';
import { ExpenseFormDrawer } from './expense-form-drawer';

interface ExpensesWorkspaceProps {
  readonly expenses: readonly ExpenseAdminDto[];
  readonly summary: ExpensesSummaryDto;
  readonly exchangeSellRate: string;
}

export function ExpensesWorkspace({
  expenses,
  summary,
  exchangeSellRate,
}: ExpensesWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailExpense, setDetailExpense] = useState<ExpenseAdminDto | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (categoryFilter !== 'ALL' && exp.category !== categoryFilter) {
        return false;
      }
      if (!term) return true;
      const haystack = [exp.description, exp.categoryLabel, exp.receiptRef, exp.notes]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [expenses, search, categoryFilter]);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Gastos Operativos</h1>
          <p className="mt-1 text-sm text-muted">
            Control de empaques, envíos, pauta y otros egresos para calcular la utilidad neta real.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="btn-island btn-island-primary"
        >
          + Registrar gasto
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Gastos registrados
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalExpenses}
          </p>
          <p className="mt-1 text-xs text-muted">Movimientos históricos</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Total gastos (CRC)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalAmountCrcFormatted}
          </p>
          <p className="mt-1 text-xs text-muted">Consolidado en colones</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Referencia USD
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalAmountUsdFormatted}
          </p>
          <p className="mt-1 text-xs text-muted">Al tipo de cambio vigente</p>
        </article>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por descripción, comprobante o nota..."
          aria-label="Buscar gasto"
          className="input-precise"
        />

        <CustomSelect
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: 'ALL', label: 'Todas las categorías' },
            { value: 'packaging', label: 'Empaques / Unboxing' },
            { value: 'shipping', label: 'Envíos / Mensajería' },
            { value: 'marketing', label: 'Pauta / Marketing' },
            { value: 'platform', label: 'Plataforma / Herramientas' },
    { value: 'royalties', label: 'Regalías' },
            { value: 'other', label: 'Otros gastos' },
          ]}
          ariaLabel="Filtrar por categoría de gasto"
        />
      </div>

      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {expenses.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Sin gastos registrados todavía
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Registra tus gastos de cajas, envíos o pauta para conocer tu utilidad neta real en el Dashboard.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Ningún gasto coincide con los filtros aplicados.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Fecha</th>
                <th className="px-4 py-3 font-semibold">Categoría / Detalle</th>
                <th className="px-4 py-3 font-semibold">Pago / Ref</th>
                <th className="px-4 py-3 text-right font-semibold">Monto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((exp) => (
                <tr
                  key={exp.id}
                  onClick={() => setDetailExpense(exp)}
                  className="cursor-pointer hover:bg-admin-bg/70 transition-colors"
                >
                  <td className="tabular-nums px-4 py-3.5 text-xs font-semibold text-ink">
                    {exp.expenseDateFormatted}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="badge-semantic badge-neutral">{exp.categoryLabel}</span>
                    <div className="mt-1 font-medium text-ink">{exp.description}</div>
                    {exp.notes && <div className="mt-0.5 text-xs text-muted">{exp.notes}</div>}
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="font-medium text-ink">{exp.paymentMethodLabel}</div>
                    {exp.receiptRef && (
                      <div className="tabular-nums mt-0.5 text-muted">Ref: {exp.receiptRef}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="tabular-nums font-semibold text-ink">
                      {exp.amountOriginalFormatted}
                    </div>
                    {exp.currency === 'USD' && (
                      <div className="tabular-nums mt-0.5 text-xs text-muted">
                        {exp.amountCrcFormatted} (TC ₡{exp.exchangeRateUsed})
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ExpenseFormDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        exchangeSellRate={exchangeSellRate}
      />

      <Drawer
        open={detailExpense !== null}
        onClose={() => setDetailExpense(null)}
        size="md"
        title="Detalle de gasto operativo"
        subtitle={
          detailExpense
            ? `${detailExpense.expenseDateFormatted} · ${detailExpense.categoryLabel}`
            : undefined
        }
      >
        {detailExpense && (
          <div className="space-y-4">
            <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Monto ({detailExpense.currency})
              </p>
              <p className="tabular-nums mt-1 text-2xl font-semibold text-ink">
                {detailExpense.amountOriginalFormatted}
              </p>
              {detailExpense.currency === 'USD' && (
                <p className="tabular-nums mt-0.5 text-xs text-muted">
                  {detailExpense.amountCrcFormatted} (TC ₡{detailExpense.exchangeRateUsed})
                </p>
              )}
            </div>

            <dl className="grid gap-3 rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 text-xs sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="font-semibold text-muted">Descripción</dt>
                <dd className="mt-0.5 text-sm font-medium text-ink">{detailExpense.description}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">Categoría</dt>
                <dd className="mt-0.5 text-ink">{detailExpense.categoryLabel}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">Método de pago</dt>
                <dd className="mt-0.5 text-ink">{detailExpense.paymentMethodLabel}</dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">Comprobante / Referencia</dt>
                <dd className="tabular-nums mt-0.5 text-ink">
                  {detailExpense.receiptRef || 'Sin comprobante'}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-muted">Fecha</dt>
                <dd className="tabular-nums mt-0.5 text-ink">
                  {detailExpense.expenseDateFormatted}
                </dd>
              </div>
              {detailExpense.notes && (
                <div className="sm:col-span-2">
                  <dt className="font-semibold text-muted">Notas</dt>
                  <dd className="mt-0.5 text-ink">{detailExpense.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        )}
      </Drawer>
    </section>
  );
}
