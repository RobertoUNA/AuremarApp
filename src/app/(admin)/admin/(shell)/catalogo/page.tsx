import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createInventoryService } from '@/modules/inventory';
import { toProductAdminDto } from '../../catalog-dto';
import { CatalogInventoryWorkspace } from '../../catalog-inventory-workspace';
import { getSeededCatalogTaxonomies } from '../../taxonomy-seed';

export const dynamic = 'force-dynamic';

export default async function AdminCatalogInventoryPage() {
  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const inventoryService = createInventoryService();

  const [rateResult, products, inventorySummary, taxonomies] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts(),
    inventoryService.getSummary(),
    getSeededCatalogTaxonomies({ activeOnly: true }),
  ]);

  const productDtos = products.map((product) =>
    toProductAdminDto(product, rateResult.snapshot.sellRate),
  );

  return (
    <CatalogInventoryWorkspace
      products={productDtos}
      summary={inventorySummary}
      exchangeSellRate={rateResult.snapshot.sellRate}
      collections={taxonomies.collections}
      productTypes={taxonomies.productTypes}
      brands={taxonomies.brands}
    />
  );
}
