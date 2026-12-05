import Link from 'next/link';
import { brandConfig } from '@/brand/config';
import { convertMoney, formatMoney } from '@/core/money';
import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createInventoryService, getStockHealthStatus } from '@/modules/inventory';
import { ExchangeRateCard } from '../exchange-rate-card';
import { getSeededCatalogTaxonomies } from '../taxonomy-seed';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const inventoryService = createInventoryService();

  const [rateResult, products, summary, taxonomies] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts(),
    inventoryService.getSummary(),
    getSeededCatalogTaxonomies({ activeOnly: true }),
  ]);

  let inventoryValueCrcMinor = 0n;
  for (const product of products) {
    if (product.status === 'archived' || product.stockQuantity <= 0) continue;
    const lineValueOriginal = product.priceGrossMinor * BigInt(product.stockQuantity);
    const lineValueCrc = convertMoney(
      lineValueOriginal,
      product.currency,
      'CRC',
      rateResult.snapshot.sellRate,
    );
    inventoryValueCrcMinor += lineValueCrc;
  }

  const inventoryValueUsdMinor = convertMoney(
    inventoryValueCrcMinor,
    'CRC',
    'USD',
    rateResult.snapshot.sellRate,
  );

  const alertProducts = products.filter(
    (product) =>
      product.status !== 'archived' &&
      getStockHealthStatus(product.stockQuantity, product.minStockAlert) !== 'in_stock',
  );

  const collectionLabelByCode = new Map(
    taxonomies.collections.map((item) => [item.code, item.label]),
  );

  const countsByLine = new Map<string, number>();
  for (const product of products) {
    if (product.status === 'archived') continue;
    countsByLine.set(
      product.categoryCode,
      (countsByLine.get(product.categoryCode) ?? 0) + 1,
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Dashboard Administrativo
          </h1>
          <p className="mt-1 text-sm text-muted">
            Resumen operativo de {brandConfig.name} en Costa Rica ({brandConfig.currency.base} / USD).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/compras" className="btn-island btn-island-soft">
            Registrar compra
          </Link>
          <Link href="/admin/catalogo" className="btn-island btn-island-primary">
            Gestionar catálogo
          </Link>
        </div>
      </header>

      <ExchangeRateCard
        buyRate={rateResult.snapshot.buyRate}
        sellRate={rateResult.snapshot.sellRate}
        indicatorDate={rateResult.snapshot.indicatorDate}
        isManualOverride={rateResult.snapshot.isManualOverride}
        isStaleFallback={rateResult.isStaleFallback}
        syncError={rateResult.syncError}
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            SKUs activos
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.activeProducts}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            {summary.totalProducts} registrados
          </p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Unidades disponibles
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalUnits}
          </p>
          <p className="mt-1 text-xs text-muted">Existencias totales</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Valor catálogo (venta)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {formatMoney(inventoryValueCrcMinor, 'CRC')}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            Ref. {formatMoney(inventoryValueUsdMinor, 'USD')} (IVA 13% inc.)
          </p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Alertas de stock
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.lowStockCount + summary.outOfStockCount}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            {summary.lowStockCount} bajo · {summary.outOfStockCount} agotado
          </p>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Atención de stock</h2>
            <Link href="/admin/catalogo" className="text-xs font-semibold text-primary hover:underline">
              Ir al inventario →
            </Link>
          </div>

          {alertProducts.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              No hay productos con stock bajo o agotados en este momento.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {alertProducts.slice(0, 6).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-ink">{item.name}</p>
                    <p className="tabular-nums text-xs text-muted">
                      SKU {item.sku} · Mínimo {item.minStockAlert}
                    </p>
                  </div>
                  <span
                    className={`badge-semantic tabular-nums ${
                      item.stockQuantity <= 0 ? 'badge-danger' : 'badge-warning'
                    }`}
                  >
                    {item.stockQuantity <= 0 ? 'Agotado' : `${item.stockQuantity} disp.`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Líneas y catálogos activos</h2>
            <Link href="/admin/catalogos" className="text-xs font-semibold text-primary hover:underline">
              Administrar catálogos →
            </Link>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {taxonomies.collections.map((col) => (
              <div
                key={col.id}
                className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3.5 py-3"
              >
                <p className="text-xs font-semibold text-ink">
                  {collectionLabelByCode.get(col.code) ?? col.code}
                </p>
                <p className="tabular-nums mt-1 text-xs text-muted">
                  {countsByLine.get(col.code) ?? 0} producto(s)
                </p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs text-muted">
            Categorías / tipos de producto configurados:{' '}
            <strong className="tabular-nums text-ink">{taxonomies.productTypes.length}</strong>
          </p>
        </article>
      </section>
    </div>
  );
}
