import { getSeededCatalogTaxonomies } from '../../taxonomy-seed';
import { TaxonomiesWorkspace } from './taxonomies-workspace';

export const dynamic = 'force-dynamic';

export default async function AdminTaxonomiesPage() {
  const taxonomies = await getSeededCatalogTaxonomies({ activeOnly: false });

  return (
    <TaxonomiesWorkspace
      collections={taxonomies.collections}
      productTypes={taxonomies.productTypes}
      brands={taxonomies.brands}
    />
  );
}
