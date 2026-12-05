import { brandConfig } from '@/brand/config';
import { createCatalogService, type SeedTaxonomyInput } from '@/modules/catalog';
import { toCatalogTaxonomyDto, type CatalogTaxonomyDto } from './catalog-dto';

export async function getSeededCatalogTaxonomies(options?: {
  activeOnly?: boolean;
}): Promise<{
  readonly collections: CatalogTaxonomyDto[];
  readonly productTypes: CatalogTaxonomyDto[];
}> {
  const catalogService = createCatalogService();

  const seeds: SeedTaxonomyInput[] = [
    ...brandConfig.collections.map((item, idx) => ({
      groupKey: 'collection' as const,
      code: item.code,
      label: item.label,
      description: item.description,
      sortOrder: idx,
    })),
    ...brandConfig.defaultProductTypes.map((item, idx) => ({
      groupKey: 'product_type' as const,
      code: item.code,
      label: item.label,
      description: item.description,
      sortOrder: idx,
    })),
  ];

  await catalogService.ensureSeedTaxonomies(seeds);

  const [collections, productTypes] = await Promise.all([
    catalogService.listTaxonomies('collection', options),
    catalogService.listTaxonomies('product_type', options),
  ]);

  return {
    collections: collections.map(toCatalogTaxonomyDto),
    productTypes: productTypes.map(toCatalogTaxonomyDto),
  };
}
