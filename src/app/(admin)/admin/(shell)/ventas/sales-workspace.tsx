'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import type { SaleAdminDto, SalesSummaryDto } from '../../sales-dto';
import { SaleFormDrawer, type SellableProductOption } from './sale-form-drawer';

interface SalesWorkspaceProps {
  readonly sales: readonly SaleAdminDto[];
  readonly summary: SalesSummaryDto;
  readonly sellableProducts: readonly SellableProductOption[];
  readonly exchangeSellRate: string;
}

export function SalesWorkspace({
  sales,
  summary,
  sellableProducts,
  exchangeSellRate,
}: SalesWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailSale, setDetailSale] = useState<SaleAdminDto | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();

    return sales.filter((sale) => {
      if (channelFilter !== 'ALL' && sale.channel !== channelFilter) {
        return false;
      }
      if (!term) return true;

      const haystack = [
        sale.customerName,
        sale.paymentReference,
        sale.channelLabel,
        sale.paymentMethodLabel,
        ...sale.items.map((i) => `${i.productName} ${i.productSku}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [sales, search, channelFilter]);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Ventas</h1>
          <p className="mt-1 text-sm text-muted">
            Registro ágil por canal directo con descuento automático de inventario y desglose de IVA 13%.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          disabled={sellableProducts.length === 0}
          className="btn-island btn-island-primary disabled:opacity-50"
        >
          + Registrar venta
        </button>
      </header>

      {sellableProducts.length === 0 && (
        <div
          role="status"
          className="rounded-[var(--card-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
        >
          No hay productos con existencias disponibles. Ingresa stock en{' '}
          <Link href="/admin/compras" className="font-semibold underline underline-offset-2">
            Compras
          </Link>{' '}
          o en{' '}
          <Link href="/admin/catalogo" className="font-semibold underline underline-offset-2">
            Catálogo e Inventario
          </Link>
          .
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Ventas brutas (CRC)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalGrossCrcFormatted}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            Neto {summary.subtotalNetCrcFormatted}
          </p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            IVA 13% recaudado
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.vatCollectedCrcFormatted}
          </p>
          <p className="mt-1 text-xs text-muted">Impuesto al valor agregado CR</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Órdenes cerradas
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalSales}
          </p>
          <p className="mt-1 text-xs text-muted">Total registradas</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Unidades vendidas
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalUnitsSold}
          </p>
          <p className="mt-1 text-xs text-muted">Descontadas del inventario</p>
        </article>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por cliente, referencia SINPE, producto o SKU..."
          aria-label="Buscar venta"
          className="input-precise"
        />

        <CustomSelect
          value={channelFilter}
          onChange={setChannelFilter}
          options={[
            { value: 'ALL', label: 'Todos los canales' },
            { value: 'whatsapp', label: 'WhatsApp' },
            { value: 'instagram', label: 'Instagram' },
            { value: 'in_person', label: 'Entrega personal' },
            { value: 'fair', label: 'Feria / Evento' },
          ]}
          ariaLabel="Filtrar por canal"
        />
      </div>

      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {sales.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Aún no hay ventas registradas
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Registra tus ventas cerradas por WhatsApp, Instagram, entregas personales o ferias para controlar el IVA 13% y el stock en vivo.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Ninguna venta coincide con los filtros aplicados.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Fecha / Canal</th>
                <th className="px-4 py-3 font-semibold">Productos</th>
                <th className="px-4 py-3 font-semibold">Pago</th>
                <th className="px-4 py-3 text-right font-semibold">Subtotal / IVA 13%</th>
                <th className="px-4 py-3 text-right font-semibold">Total cobrado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((sale) => (
                <tr
                  key={sale.id}
                  onClick={() => setDetailSale(sale)}
                  className="cursor-pointer hover:bg-admin-bg/70 transition-colors"
                >
                  <td className="px-4 py-3.5">
                    <div className="tabular-nums font-semibold text-ink">
                      {sale.saleDateFormatted}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="badge-semantic badge-botanical">{sale.channelLabel}</span>
                      {sale.customerName && (
                        <span className="text-xs text-muted">{sale.customerName}</span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <ul className="space-y-1 text-xs">
                      {sale.items.map((item) => (
                        <li key={item.id} className="text-ink">
                          <span className="tabular-nums font-semibold">{item.quantity}×</span>{' '}
                          {item.productName}{' '}
                          <span className="tabular-nums text-muted">
                            ({item.unitPriceGrossFormatted})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>

                  <td className="px-4 py-3.5 text-xs">
                    <div className="font-semibold text-ink">{sale.paymentMethodLabel}</div>
                    {sale.paymentReference && (
                      <div className="tabular-nums mt-0.5 text-muted">
                        Ref: {sale.paymentReference}
                      </div>
                    )}
                  </td>

                  <td className="tabular-nums px-4 py-3.5 text-right text-xs text-muted">
                    <div>Neto: {sale.subtotalNetOriginalFormatted}</div>
                    <div className="mt-0.5">IVA: {sale.vatOriginalFormatted}</div>
                  </td>

                  <td className="px-4 py-3.5 text-right">
                    <div className="tabular-nums font-semibold text-ink">
                      {sale.totalGrossOriginalFormatted}
                    </div>
                    {sale.currency === 'USD' && (
                      <div className="tabular-nums mt-0.5 text-xs text-muted">
                        {sale.totalGrossCrcFormatted} (TC ₡{sale.exchangeRateUsed})
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <SaleFormDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        products={sellableProducts}
        exchangeSellRate={exchangeSellRate}
      />

      <Drawer
        open={detailSale !== null}
        onClose={() => setDetailSale(null)}
        size="lg"
        title={detailSale?.customerName ? `Venta · ${detailSale.customerName}` : 'Detalle de venta'}
        subtitle={
          detailSale ? `${detailSale.saleDateFormatted} · ${detailSale.channelLabel}` : undefined
        }
      >
        {detailSale && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Total cobrado ({detailSale.currency})
                </p>
                <p className="tabular-nums mt-1 text-xl font-semibold text-ink">
                  {detailSale.totalGrossOriginalFormatted}
                </p>
                {detailSale.currency === 'USD' && (
                  <p className="tabular-nums mt-0.5 text-xs text-muted">
                    {detailSale.totalGrossCrcFormatted} (TC ₡{detailSale.exchangeRateUsed})
                  </p>
                )}
              </div>

              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Desglose IVA 13%
                </p>
                <p className="tabular-nums mt-1 text-sm font-semibold text-ink">
                  Neto: {detailSale.subtotalNetOriginalFormatted}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-muted">
                  IVA: {detailSale.vatOriginalFormatted}
                </p>
              </div>

              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Pago y canal
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {detailSale.paymentMethodLabel}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-muted">
                  {detailSale.paymentReference
                    ? `Ref: ${detailSale.paymentReference}`
                    : detailSale.channelLabel}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-admin-bg uppercase tracking-wider text-muted">
                    <th className="px-3.5 py-2.5 font-semibold">Producto</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Cant.</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Precio unit.</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detailSale.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-ink">{item.productName}</p>
                        <p className="tabular-nums text-[11px] text-muted">{item.productSku}</p>
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-medium text-ink">
                        {item.quantity}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right text-ink">
                        {item.unitPriceGrossFormatted}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-ink">
                        {item.lineGrossFormatted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailSale.notes && (
              <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-muted">Notas</p>
                <p className="mt-1 text-ink">{detailSale.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </section>
  );
}
