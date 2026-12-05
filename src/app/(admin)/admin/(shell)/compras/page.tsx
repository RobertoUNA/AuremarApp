import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createPurchaseService } from '@/modules/purchases';
import { toPurchaseAdminDto, toPurchasesSummaryDto } from '../../purchases-dto';
import { PurchasesWorkspace } from './purchases-workspace';

export const dynamic = 'force-dynamic';

export default async function AdminPurchasesPage() {
  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const purchaseService = createPurchaseService();

  const [rateResult, products, purchases, summary] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts(),
    purchaseService.listPurchases(50),
    purchaseService.getSummary(),
  ]);

  const purchasableProducts = products
    .filter((p) => p.status !== 'archived')
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      brand: p.brand ?? '',
      stockQuantity: p.stockQuantity,
    }));

  return (
    <PurchasesWorkspace
      purchases={purchases.map(toPurchaseAdminDto)}
      summary={toPurchasesSummaryDto(summary)}
      products={purchasableProducts}
      exchangeSellRate={rateResult.snapshot.sellRate}
    />
  );
}
