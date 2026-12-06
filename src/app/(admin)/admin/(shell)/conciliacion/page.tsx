import { createCatalogService } from '@/modules/catalog';
import { createPurchaseService } from '@/modules/purchases';
import { createReceivingService, type ReceivingCountView } from '@/modules/receiving';
import { toImportProductOption } from '../../ingestion-dto';
import { toPurchaseScopeOptionDto, toReceivingCountDto } from '../../receiving-dto';
import { ReceivingWorkspace } from './receiving-workspace';

export const dynamic = 'force-dynamic';

interface AdminReceivingPageProps {
  readonly searchParams: Promise<{ count?: string | string[] }>;
}

export default async function AdminReceivingPage({ searchParams }: AdminReceivingPageProps) {
  const params = await searchParams;
  const requestedId = typeof params.count === 'string' ? params.count : undefined;

  const receivingService = createReceivingService();
  const purchaseService = createPurchaseService();
  const catalogService = createCatalogService();

  const [counts, purchases, products] = await Promise.all([
    receivingService.listCounts(25),
    purchaseService.listPurchases(50),
    catalogService.listProducts(),
  ]);

  let active: ReceivingCountView | null = null;
  if (requestedId) {
    try {
      active = await receivingService.getCount(requestedId);
    } catch {
      active = null;
    }
  }
  if (!active) {
    active = counts.find((item) => item.status === 'open') ?? null;
  }

  return (
    <ReceivingWorkspace
      activeCount={active ? toReceivingCountDto(active) : null}
      history={counts.map(toReceivingCountDto)}
      purchases={purchases.map(toPurchaseScopeOptionDto)}
      products={products.map(toImportProductOption)}
    />
  );
}
