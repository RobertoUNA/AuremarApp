import { convertMoney, minorToMajorString } from '@/core/money';
import { createCatalogService } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createSaleService } from '@/modules/sales';
import { toSaleAdminDto, toSalesSummaryDto } from '../../sales-dto';
import { SalesWorkspace } from './sales-workspace';

export const dynamic = 'force-dynamic';

export default async function AdminSalesPage() {
  const exchangeRateService = createExchangeRateService();
  const catalogService = createCatalogService();
  const saleService = createSaleService();

  const [rateResult, products, sales, summary] = await Promise.all([
    exchangeRateService.getActiveRate(),
    catalogService.listProducts({ inStockOnly: true }),
    saleService.listSales(50),
    saleService.getSummary(),
  ]);

  const sellRate = rateResult.snapshot.sellRate;

  const sellableProducts = products
    .filter((p) => p.status !== 'archived' && p.stockQuantity > 0)
    .map((p) => {
      const priceCrcMinor = convertMoney(p.priceGrossMinor, p.currency, 'CRC', sellRate);
      const priceUsdMinor = convertMoney(p.priceGrossMinor, p.currency, 'USD', sellRate);
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand ?? '',
        stockQuantity: p.stockQuantity,
        defaultPriceCrcMajor: minorToMajorString(priceCrcMinor),
        defaultPriceUsdMajor: minorToMajorString(priceUsdMinor),
      };
    });

  return (
    <SalesWorkspace
      sales={sales.map(toSaleAdminDto)}
      summary={toSalesSummaryDto(summary)}
      sellableProducts={sellableProducts}
      exchangeSellRate={sellRate}
    />
  );
}
