import { createCatalogService } from '@/modules/catalog';
import { createIngestionService, type ImportBatchView } from '@/modules/ingestion';
import {
  toImportBatchAdminDto,
  toImportHistoryItemDto,
  toImportProductOption,
} from '../../ingestion-dto';
import { getSeededCatalogTaxonomies } from '../../taxonomy-seed';
import { IngestionWorkspace } from './ingestion-workspace';

export const dynamic = 'force-dynamic';

interface AdminImportsPageProps {
  readonly searchParams: Promise<{ batch?: string | string[] }>;
}

export default async function AdminImportsPage({ searchParams }: AdminImportsPageProps) {
  const params = await searchParams;
  const requestedBatchId = typeof params.batch === 'string' ? params.batch : undefined;

  const ingestionService = createIngestionService();
  const catalogService = createCatalogService();

  const [batches, products, taxonomies] = await Promise.all([
    ingestionService.listBatches(25),
    catalogService.listProducts(),
    getSeededCatalogTaxonomies({ activeOnly: true }),
  ]);

  let activeBatch: ImportBatchView | null = null;
  if (requestedBatchId) {
    try {
      activeBatch = await ingestionService.getBatch(requestedBatchId);
    } catch {
      activeBatch = null;
    }
  }
  if (!activeBatch) {
    activeBatch = batches.find((batch) => batch.status === 'draft') ?? null;
  }

  const productOptions = products.map(toImportProductOption);
  const history = batches.map(toImportHistoryItemDto);
  const activeBatchDto = activeBatch
    ? toImportBatchAdminDto(activeBatch, productOptions)
    : null;

  return (
    <IngestionWorkspace
      activeBatch={activeBatchDto}
      history={history}
      products={productOptions}
      collections={taxonomies.collections}
      productTypes={taxonomies.productTypes}
      brands={taxonomies.brands}
    />
  );
}
