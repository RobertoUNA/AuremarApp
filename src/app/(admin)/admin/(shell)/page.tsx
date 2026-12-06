import Link from 'next/link';
import { brandConfig } from '@/brand/config';
import { convertMoney, formatMoney } from '@/core/money';
import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import {
  calculatePeriodProfitSummary,
  createExpenseService,
} from '@/modules/expenses';
import { createInventoryService, getStockHealthStatus } from '@/modules/inventory';
import { createPurchaseService } from '@/modules/purchases';
import { createSaleService } from '@/modules/sales';
import { buildDashboardChartsData } from '../dashboard-analytics';
import { DashboardCharts } from '../dashboard-charts';
import { ExchangeRateCard } from '../exchange-rate-card';
import { getSeededCatalogTaxonomies } from '../taxonomy-seed';

export const dynamic = 'force-dynamic';

type PeriodKey = 'all' | 'month' | '30d';

function resolvePeriodRange(period: PeriodKey): { from?: Date; label: string } {
  const now = new Date();
  if (period === 'month') {
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: startOfMonth, label: 'Mes actual' };
  }
  if (period === '30d') {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { from: thirtyDaysAgo, label: 'Últimos 30 días' };
  }
  return { label: 'Acumulado histórico' };
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ period?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const period: PeriodKey =
    resolvedSearchParams.period === 'month' || resolvedSearchParams.period === '30d'
      ? resolvedSearchParams.period
      : 'all';
  const range = resolvePeriodRange(period);

  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const inventoryService = createInventoryService();
  const purchaseService = createPurchaseService();
  const saleService = createSaleService();
  const expenseService = createExpenseService();

  const [
    rateResult,
    products,
    inventorySummary,
    salesSummary,
    expensesSummary,
    taxonomies,
    sales,
    purchases,
    expenses,
  ] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts(),
    inventoryService.getSummary(),
    saleService.getSummary({ from: range.from }),
    expenseService.getSummary({ from: range.from }),
    getSeededCatalogTaxonomies({ activeOnly: true }),
    saleService.listSales(500),
    purchaseService.listPurchases(500),
    expenseService.listExpenses(500),
  ]);

  const profit = calculatePeriodProfitSummary({
    sales: salesSummary,
    expenses: expensesSummary,
    referenceSellRate: rateResult.snapshot.sellRate,
  });

  const chartsData = buildDashboardChartsData({
    products,
    sales,
    purchases,
    expenses,
    expensesSummary,
    profit,
    exchangeSellRate: rateResult.snapshot.sellRate,
    from: range.from,
  });

  let inventoryValueCrcMinor = 0n;
  for (const product of products) {
    if (product.status === 'archived' || product.stockQuantity <= 0) continue;
    const lineValueOriginal = product.priceGrossMinor * BigInt(product.stockQuantity);
    inventoryValueCrcMinor += convertMoney(
      lineValueOriginal,
      product.currency,
      'CRC',
      rateResult.snapshot.sellRate,
    );
  }

  const alertProducts = products.filter(
    (product) =>
      product.status !== 'archived' &&
      getStockHealthStatus(product.stockQuantity, product.minStockAlert) !== 'in_stock',
  );

  const periodLinks: Array<{ key: PeriodKey; label: string }> = [
    { key: 'all', label: 'Todo' },
    { key: 'month', label: 'Este mes' },
    { key: '30d', label: 'Últimos 30 días' },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Dashboard Administrativo
          </h1>
          <p className="mt-1 text-sm text-muted">
            Resumen operativo y financiero de {brandConfig.name} ({range.label}).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/admin/ventas" className="btn-island btn-island-primary">
            + Registrar venta
          </Link>
          <Link href="/admin/compras" className="btn-island btn-island-soft">
            Registrar compra
          </Link>
          <Link href="/admin/importaciones" className="btn-island btn-island-soft">
            Importar facturas
          </Link>
          <Link href="/admin/gastos" className="btn-island btn-island-soft">
            Registrar gasto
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

      {/* Resumen ejecutivo de utilidad por período */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
            Resumen de Utilidad ({range.label})
          </h2>

          <div className="inline-flex rounded-[var(--btn-radius)] border border-border bg-surface p-1 text-xs">
            {periodLinks.map((item) => (
              <Link
                key={item.key}
                href={item.key === 'all' ? '/admin' : `/admin?period=${item.key}`}
                className={`rounded-[var(--btn-radius)] px-3 py-1 font-semibold transition-colors ${
                  period === item.key
                    ? 'bg-primary text-primary-fg'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Ventas brutas
            </p>
            <p className="tabular-nums mt-2 text-xl font-semibold text-ink">
              {formatMoney(profit.grossSalesCrcMinor, 'CRC')}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted">
              {formatMoney(profit.grossSalesUsdMinor, 'USD')} · {salesSummary.totalSales} orden(es)
            </p>
          </article>

          <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              IVA 13% recaudado
            </p>
            <p className="tabular-nums mt-2 text-xl font-semibold text-ink">
              {formatMoney(profit.vatCollectedCrcMinor, 'CRC')}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted">
              Neto {formatMoney(profit.netSalesCrcMinor, 'CRC')}
            </p>
          </article>

          <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Costo mercadería
            </p>
            <p className="tabular-nums mt-2 text-xl font-semibold text-ink">
              {formatMoney(profit.cogsCrcMinor, 'CRC')}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted">
              {salesSummary.totalUnitsSold} unidad(es) vendidas
            </p>
          </article>

          <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Gastos operativos
            </p>
            <p className="tabular-nums mt-2 text-xl font-semibold text-ink">
              {formatMoney(profit.operatingExpensesCrcMinor, 'CRC')}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted">
              {expensesSummary.totalExpenses} gasto(s)
            </p>
          </article>

          <article className="rounded-[var(--card-radius)] border border-border-strong bg-surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Utilidad neta real
            </p>
            <p
              className={`tabular-nums mt-2 text-xl font-semibold ${
                profit.netProfitCrcMinor < 0n ? 'text-danger-fg' : 'text-success-fg'
              }`}
            >
              {formatMoney(profit.netProfitCrcMinor, 'CRC')}
            </p>
            <p className="tabular-nums mt-1 text-xs text-muted">
              {formatMoney(profit.netProfitUsdMinor, 'USD')}
            </p>
          </article>
        </div>
      </section>

      {/* Gráficos ejecutivos interactivos */}
      <DashboardCharts data={chartsData} />

      {/* Inventario y Alertas */}
      <section className="grid gap-6 lg:grid-cols-2">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-ink">Atención de stock</h2>
            <Link href="/admin/catalogo" className="text-xs font-semibold text-primary hover:underline">
              Ir al inventario →
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
            <span>
              SKUs activos: <strong className="tabular-nums text-ink">{inventorySummary.activeProducts}</strong>
            </span>
            <span>
              Unidades: <strong className="tabular-nums text-ink">{inventorySummary.totalUnits}</strong>
            </span>
            <span>
              Valor venta: <strong className="tabular-nums text-ink">{formatMoney(inventoryValueCrcMinor, 'CRC')}</strong>
            </span>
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
            <h2 className="text-base font-semibold text-ink">Catálogos y accesos rápidos</h2>
            <Link href="/admin/catalogos" className="text-xs font-semibold text-primary hover:underline">
              Administrar catálogos →
            </Link>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Link
              href="/admin/catalogo"
              className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-4 py-3 text-sm font-medium text-ink hover:border-border-strong"
            >
              Catálogo e Inventario
              <p className="mt-0.5 text-xs font-normal text-muted">
                {taxonomies.collections.length} líneas · {taxonomies.productTypes.length} tipos · {taxonomies.brands.length} marcas
              </p>
            </Link>
            <Link
              href="/admin/compras"
              className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-4 py-3 text-sm font-medium text-ink hover:border-border-strong"
            >
              Compras
              <p className="mt-0.5 text-xs font-normal text-muted">
                Costo final pagado y recálculo de costo promedio
              </p>
            </Link>
            <Link
              href="/admin/importaciones"
              className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-4 py-3 text-sm font-medium text-ink hover:border-border-strong"
            >
              Importaciones
              <p className="mt-0.5 text-xs font-normal text-muted">
                Carga masiva de facturas Excel/CSV con revisión por lote
              </p>
            </Link>
            <Link
              href="/admin/ventas"
              className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-4 py-3 text-sm font-medium text-ink hover:border-border-strong"
            >
              Ventas (IVA 13%)
              <p className="mt-0.5 text-xs font-normal text-muted">
                WhatsApp, Instagram, entregas y ferias
              </p>
            </Link>
            <Link
              href="/admin/gastos"
              className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-4 py-3 text-sm font-medium text-ink hover:border-border-strong"
            >
              Gastos Operativos
              <p className="mt-0.5 text-xs font-normal text-muted">
                Empaques, envíos, pauta y otros egresos
              </p>
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
