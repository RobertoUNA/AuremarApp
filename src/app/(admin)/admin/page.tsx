import { brandConfig } from '@/brand/config';
import { requireAdminSession } from '@/core/auth/session';
import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createInventoryService } from '@/modules/inventory';
import { signOutAdminAction } from './actions';
import { toProductAdminDto } from './catalog-dto';
import { CatalogInventoryWorkspace } from './catalog-inventory-workspace';
import { ExchangeRateCard } from './exchange-rate-card';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const session = await requireAdminSession();
  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const inventoryService = createInventoryService();

  const [rateResult, products, inventorySummary] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts(),
    inventoryService.getSummary(),
  ]);

  const productDtos = products.map((product) =>
    toProductAdminDto(product, rateResult.snapshot.sellRate),
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <span className="font-display text-2xl font-semibold tracking-[0.2em] text-primary">
            {brandConfig.wordmark}
          </span>
          <p className="mt-1 text-xs text-muted">
            Consola Operativa Privada · Sesión: {session.user.email}
          </p>
        </div>

        <form action={signOutAdminAction}>
          <button type="submit" className="btn-island btn-island-soft">
            Cerrar sesión
          </button>
        </form>
      </header>

      <section>
        <ExchangeRateCard
          buyRate={rateResult.snapshot.buyRate}
          sellRate={rateResult.snapshot.sellRate}
          indicatorDate={rateResult.snapshot.indicatorDate}
          isManualOverride={rateResult.snapshot.isManualOverride}
          isStaleFallback={rateResult.isStaleFallback}
          syncError={rateResult.syncError}
        />
      </section>

      <CatalogInventoryWorkspace
        products={productDtos}
        summary={inventorySummary}
        exchangeSellRate={rateResult.snapshot.sellRate}
      />
    </main>
  );
}
