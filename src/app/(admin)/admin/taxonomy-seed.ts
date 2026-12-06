import { brandConfig } from '@/brand/config';
import { createCatalogService, type SeedTaxonomyInput } from '@/modules/catalog';
import { toCatalogTaxonomyDto, type CatalogTaxonomyDto } from './catalog-dto';

function brandNameToCode(name: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return normalized.length >= 2 ? normalized : `MARCA_${normalized || '01'}`;
}

export async function getSeededCatalogTaxonomies(options?: {
  activeOnly?: boolean;
}): Promise<{
  readonly collections: CatalogTaxonomyDto[];
  readonly productTypes: CatalogTaxonomyDto[];
  readonly brands: CatalogTaxonomyDto[];
}> {
  const catalogService = createCatalogService();

  const existingProducts = await catalogService.listProducts();
  const seenBrandCodes = new Set(brandConfig.defaultBrands.map((b) => b.code.toUpperCase()));
  const existingBrandSeeds: SeedTaxonomyInput[] = [];
  let extraOrder = brandConfig.defaultBrands.length;

  for (const product of existingProducts) {
    const rawBrand = product.brand?.trim();
    if (!rawBrand) continue;
    const code = brandNameToCode(rawBrand);
    if (seenBrandCodes.has(code)) continue;
    seenBrandCodes.add(code);
    existingBrandSeeds.push({
      groupKey: 'brand',
      code,
      label: rawBrand,
      description: null,
      sortOrder: extraOrder++,
    });
  }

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
    ...brandConfig.defaultBrands.map((item, idx) => ({
      groupKey: 'brand' as const,
      code: item.code,
      label: item.label,
      description: item.description,
      sortOrder: idx,
    })),
    ...existingBrandSeeds,
  ];

  await catalogService.ensureSeedTaxonomies(seeds);

  const [collections, productTypes, brands] = await Promise.all([
    catalogService.listTaxonomies('collection', options),
    catalogService.listTaxonomies('product_type', options),
    catalogService.listTaxonomies('brand', options),
  ]);

  return {
    collections: collections.map(toCatalogTaxonomyDto),
    productTypes: productTypes.map(toCatalogTaxonomyDto),
    brands: brands.map(toCatalogTaxonomyDto),
  };
}
