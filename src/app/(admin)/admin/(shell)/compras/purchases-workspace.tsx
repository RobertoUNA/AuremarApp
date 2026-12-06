'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Drawer } from '@/components/ui/drawer';
import type { PurchaseAdminDto, PurchasesSummaryDto } from '../../purchases-dto';
import {
  PurchaseFormDrawer,
  type PurchasableProductOption,
} from './purchase-form-drawer';

interface PurchasesWorkspaceProps {
  readonly purchases: readonly PurchaseAdminDto[];
  readonly summary: PurchasesSummaryDto;
  readonly products: readonly PurchasableProductOption[];
  readonly exchangeSellRate: string;
}

export function PurchasesWorkspace({
  purchases,
  summary,
  products,
  exchangeSellRate,
}: PurchasesWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailPurchase, setDetailPurchase] = useState<PurchaseAdminDto | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return purchases;

    return purchases.filter((purchase) => {
      const haystack = [
        purchase.sourceDocumentRef,
        purchase.notes,
        purchase.currency,
        ...purchase.items.map((item) => `${item.productName} ${item.productSku}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [purchases, search]);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Compras</h1>
          <p className="mt-1 text-sm text-muted">
            Entradas de producto terminado por costo final pagado en CRC o USD con actualización automática de inventario.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          disabled={products.length === 0}
          className="btn-island btn-island-primary disabled:opacity-50"
        >
          + Registrar compra
        </button>
      </header>

      {products.length === 0 && (
        <div
          role="status"
          className="rounded-[var(--card-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
        >
          Primero crea al menos un producto en{' '}
          <Link href="/admin/catalogo" className="font-semibold underline underline-offset-2">
            Catálogo e Inventario
          </Link>{' '}
          para poder registrar entradas de mercadería.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Compras registradas
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalPurchases}
          </p>
          <p className="mt-1 text-xs text-muted">Histórico con tipo de cambio congelado</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Inversión acumulada (CRC)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalInvestedCrcFormatted}
          </p>
          <p className="mt-1 text-xs text-muted">Consolidado en moneda funcional</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Unidades ingresadas
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalUnitsPurchased}
          </p>
          <p className="mt-1 text-xs text-muted">Sumadas al stock disponible</p>
        </article>
      </div>

      <div>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por comprobante, producto, SKU o nota..."
          aria-label="Buscar compra"
          className="input-precise max-w-md"
        />
      </div>

      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {purchases.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Aún no hay compras registradas
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Registra tus compras de mercadería para actualizar automáticamente existencias, último costo y costo promedio.
            </p>
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="btn-island btn-island-primary mt-5"
              >
                + Registrar primera compra
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Ninguna compra coincide con tu búsqueda.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Fecha / Ref</th>
                <th className="px-4 py-3 font-semibold">Productos</th>
                <th className="px-4 py-3 font-semibold">Unidades</th>
                <th className="px-4 py-3 font-semibold">Moneda / TC</th>
                <th className="px-4 py-3 text-right font-semibold">Costo final pagado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((purchase) => (
                <tr
                  key={purchase.id}
                  onClick={() => setDetailPurchase(purchase)}
                  className="cursor-pointer hover:bg-admin-bg/70 transition-colors"
                >
                  <td className="px-4 py-3.5">
                    <div className="tabular-nums font-semibold text-ink">
                      {purchase.purchaseDateFormatted}
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      {purchase.sourceDocumentRef || 'Sin comprobante'}
                    </div>
                  </td>

                  <td className="px-4 py-3.5">
                    <ul className="space-y-1 text-xs">
                      {purchase.items.map((item) => (
                        <li key={item.id} className="text-ink">
                          <span className="tabular-nums font-semibold">{item.quantity}×</span>{' '}
                          {item.productName}{' '}
                          <span className="tabular-nums text-muted">
                            ({item.finalUnitCostOriginalFormatted} c/u)
                          </span>
                        </li>
                      ))}
                    </ul>
                    {purchase.notes && (
                      <p className="mt-1 text-xs text-muted">{purchase.notes}</p>
                    )}
                  </td>

                  <td className="tabular-nums px-4 py-3.5 font-semibold text-ink">
                    {purchase.totalUnits}
                  </td>

                  <td className="px-4 py-3.5 text-xs">
                    <span className="badge-semantic badge-neutral">{purchase.currency}</span>
                    <div className="tabular-nums mt-1 text-muted">
                      TC ₡{purchase.exchangeRateUsed}
                    </div>
                    {purchase.taxInformativeLabel && (
                      <div className="tabular-nums mt-0.5 text-[11px] text-muted">
                        {purchase.taxInformativeLabel}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right">
                    <div className="tabular-nums font-semibold text-ink">
                      {purchase.totalPaidOriginalFormatted}
                    </div>
                    {purchase.currency === 'USD' && (
                      <div className="tabular-nums mt-0.5 text-xs text-muted">
                        {purchase.totalPaidCrcFormatted}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <PurchaseFormDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        products={products}
        exchangeSellRate={exchangeSellRate}
      />

      <Drawer
        open={detailPurchase !== null}
        onClose={() => setDetailPurchase(null)}
        size="lg"
        title={
          detailPurchase?.sourceDocumentRef
            ? `Compra · ${detailPurchase.sourceDocumentRef}`
            : 'Detalle de compra'
        }
        subtitle={detailPurchase ? detailPurchase.purchaseDateFormatted : undefined}
      >
        {detailPurchase && (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Total pagado ({detailPurchase.currency})
                </p>
                <p className="tabular-nums mt-1 text-xl font-semibold text-ink">
                  {detailPurchase.totalPaidOriginalFormatted}
                </p>
                {detailPurchase.currency === 'USD' && (
                  <p className="tabular-nums mt-0.5 text-xs text-muted">
                    {detailPurchase.totalPaidCrcFormatted} (TC ₡{detailPurchase.exchangeRateUsed})
                  </p>
                )}
              </div>

              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Unidades
                </p>
                <p className="tabular-nums mt-1 text-xl font-semibold text-ink">
                  {detailPurchase.totalUnits}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {detailPurchase.items.length} línea(s) de inventario
                </p>
              </div>

              <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Impuesto informativo
                </p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  {detailPurchase.taxInformativeLabel || 'Sin impuesto informado'}
                </p>
                <p className="tabular-nums mt-0.5 text-xs text-muted">
                  Ref: {detailPurchase.sourceDocumentRef || 'Sin comprobante'}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-admin-bg uppercase tracking-wider text-muted">
                    <th className="px-3.5 py-2.5 font-semibold">Producto</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Cant.</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Costo unit.</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {detailPurchase.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-ink">{item.productName}</p>
                        <p className="tabular-nums text-[11px] text-muted">{item.productSku}</p>
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-medium text-ink">
                        {item.quantity}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right text-ink">
                        {item.finalUnitCostOriginalFormatted}
                      </td>
                      <td className="tabular-nums px-3.5 py-2.5 text-right font-semibold text-ink">
                        {item.lineTotalOriginalFormatted}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailPurchase.notes && (
              <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-muted">Notas</p>
                <p className="mt-1 text-ink">{detailPurchase.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </section>
  );
}
