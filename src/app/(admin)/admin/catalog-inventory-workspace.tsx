'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import type { InventorySummary } from '@/modules/inventory/types';
import { deleteProductAction } from './catalog-actions';
import type { CatalogTaxonomyDto, ProductAdminDto } from './catalog-dto';
import { ProductDetailModal } from './product-detail-modal';
import { ProductFormDrawer } from './product-form-drawer';

interface CatalogInventoryWorkspaceProps {
  readonly products: readonly ProductAdminDto[];
  readonly summary: InventorySummary;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

type StatusFilter = 'all' | 'low_or_out' | 'active' | 'draft' | 'published';

const stockBadgeMap = {
  in_stock: { label: 'En stock', className: 'badge-success' },
  low_stock: { label: 'Stock bajo', className: 'badge-warning' },
  out_of_stock: { label: 'Agotado', className: 'badge-danger' },
} as const;

export function CatalogInventoryWorkspace({
  products,
  summary,
  exchangeSellRate,
  collections,
  productTypes,
  brands,
}: CatalogInventoryWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [productTypeFilter, setProductTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const router = useRouter();
  const [isProductDrawerOpen, setIsProductDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductAdminDto | null>(null);
  const [detailProduct, setDetailProduct] = useState<ProductAdminDto | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductAdminDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function confirmDeleteProduct() {
    if (!deletingProduct) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const result = await deleteProductAction(deletingProduct.id);
      if (!result.ok) {
        setDeleteError(result.error ?? 'No fue posible eliminar el producto.');
        return;
      }
      setDeletingProduct(null);
      router.refresh();
    } finally {
      setDeleteBusy(false);
    }
  }

  const productTypeLabelByCode = useMemo(
    () => new Map(productTypes.map((t) => [t.code, t.label])),
    [productTypes],
  );

  const collectionOptions = useMemo(
    () => [
      { value: 'ALL', label: 'Todas las líneas' },
      ...collections.map((col) => ({ value: col.code, label: col.code })),
    ],
    [collections],
  );

  const productTypeOptions = useMemo(
    () => [
      { value: 'ALL', label: 'Todos los tipos' },
      ...productTypes.map((type) => ({ value: type.code, label: type.label })),
    ],
    [productTypes],
  );

  const statusOptions = useMemo(
    () => [
      { value: 'all', label: 'Estado: Todos' },
      { value: 'low_or_out', label: 'Stock bajo / Agotados' },
      { value: 'active', label: 'Solo activos' },
      { value: 'draft', label: 'Solo borradores' },
      { value: 'published', label: 'Visibles en tienda' },
    ],
    [],
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((item) => {
      if (categoryFilter !== 'ALL' && item.categoryCode !== categoryFilter) {
        return false;
      }
      if (productTypeFilter !== 'ALL' && item.productTypeCode !== productTypeFilter) {
        return false;
      }

      if (statusFilter === 'low_or_out' && item.stockStatus === 'in_stock') {
        return false;
      }
      if (statusFilter === 'active' && item.status !== 'active') {
        return false;
      }
      if (statusFilter === 'draft' && item.status !== 'draft') {
        return false;
      }
      if (statusFilter === 'published' && !item.published) {
        return false;
      }

      if (term) {
        const typeLabel = productTypeLabelByCode.get(item.productTypeCode) ?? '';
        const haystack = [
          item.name,
          item.brand,
          item.sku,
          item.categoryCode,
          item.productTypeCode,
          typeLabel,
          item.presentation,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) {
          return false;
        }
      }

      return true;
    });
  }, [products, search, categoryFilter, productTypeFilter, statusFilter, productTypeLabelByCode]);

  const alertCount = summary.lowStockCount + summary.outOfStockCount;

  function openNewProductDrawer() {
    setEditingProduct(null);
    setIsProductDrawerOpen(true);
  }

  function openEditProductDrawer(product: ProductAdminDto) {
    setEditingProduct(product);
    setIsProductDrawerOpen(true);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Catálogo e Inventario
          </h1>
          <p className="mt-1 text-sm text-muted">
            Producto terminado con precios en CRC/USD (IVA 13%).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/catalogos" className="btn-island btn-island-soft">
            Gestionar catálogos
          </Link>
          <button
            type="button"
            onClick={openNewProductDrawer}
            className="btn-island btn-island-primary"
          >
            <span>+ Nuevo producto</span>
          </button>
        </div>
      </div>

      {/* KPIs sobrios Opción A */}
      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            SKUs activos
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.activeProducts}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            {summary.totalProducts} registrados en total
          </p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Unidades disponibles
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {summary.totalUnits}
          </p>
          <p className="mt-1 text-xs text-muted">Existencias totales en inventario</p>
        </article>

        <article className="rounded-[var(--card-radius)] border border-border bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Alertas de stock
          </p>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-ink">
            {alertCount}
          </p>
          <p className="tabular-nums mt-1 text-xs text-muted">
            {summary.lowStockCount} stock bajo · {summary.outOfStockCount} agotados
          </p>
        </article>
      </div>

      {alertCount > 0 && (
        <div
          role="status"
          className="rounded-[var(--card-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-sm text-warning-fg"
        >
          Hay <strong className="tabular-nums">{alertCount}</strong> producto(s) por debajo del
          mínimo configurado o sin existencias. Puedes filtrar por{' '}
          <button
            type="button"
            onClick={() => setStatusFilter('low_or_out')}
            className="font-semibold underline underline-offset-2"
          >
            Stock bajo / Agotados
          </button>
          .
        </div>
      )}

      {/* Filtros operativos con droplists personalizados */}
      <div className="grid gap-3 md:grid-cols-[1fr_175px_200px_210px]">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por nombre, marca, SKU, tipo o presentación..."
          aria-label="Buscar producto"
          className="input-precise"
        />

        <CustomSelect
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={collectionOptions}
          ariaLabel="Filtrar por línea"
        />

        <CustomSelect
          value={productTypeFilter}
          onChange={setProductTypeFilter}
          options={productTypeOptions}
          ariaLabel="Filtrar por tipo de producto"
        />

        <CustomSelect
          value={statusFilter}
          onChange={(val) => setStatusFilter(val as StatusFilter)}
          options={statusOptions}
          ariaLabel="Filtrar por estado"
        />
      </div>

      {/* Tabla Editorial Operativa Limpia (Opción A) */}
      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {products.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Tu catálogo aún está vacío
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Registra tu primer producto terminado con su SKU, categoría y precio con IVA 13%
              para comenzar a operar.
            </p>
            <button
              type="button"
              onClick={openNewProductDrawer}
              className="btn-island btn-island-primary mt-5"
            >
              + Crear primer producto
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Ningún producto coincide con los filtros aplicados.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Producto</th>
                <th className="px-4 py-3 font-semibold">Marca</th>
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Clasificación</th>
                <th className="px-4 py-3 font-semibold">Existencias</th>
                <th className="px-4 py-3 text-right font-semibold">Precio (IVA 13% inc.)</th>
                <th className="px-4 py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredProducts.map((product) => {
                const badge = stockBadgeMap[product.stockStatus];
                const typeLabel =
                  productTypeLabelByCode.get(product.productTypeCode) ?? product.productTypeCode;

                return (
                  <tr
                    key={product.id}
                    onClick={() => setDetailProduct(product)}
                    className="cursor-pointer hover:bg-admin-bg/70 transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-ink">{product.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {product.presentation && <span>{product.presentation}</span>}
                        {product.status === 'draft' && (
                          <span className="badge-semantic badge-neutral">Borrador</span>
                        )}
                        {product.published && (
                          <span className="badge-semantic badge-botanical">Tienda</span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-xs font-medium text-muted">
                      {product.brand || '—'}
                    </td>

                    <td className="tabular-nums px-4 py-3.5 text-xs font-medium text-ink">
                      <div>{product.sku}</div>
                      {product.barcode && (
                        <div className="mt-0.5 text-[11px] font-normal text-muted">
                          {product.barcode}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-semibold text-ink">{product.categoryCode}</div>
                      {typeLabel && <div className="mt-0.5 text-muted">{typeLabel}</div>}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums font-semibold text-ink">
                          {product.stockQuantity}
                        </span>
                        <span className={`badge-semantic ${badge.className}`}>
                          {badge.label}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="tabular-nums font-semibold text-ink">
                        {product.priceGrossFormatted}
                      </div>
                      <div className="tabular-nums mt-0.5 text-xs text-muted">
                        {product.referenceAltGrossFormatted} · Neto {product.priceNetFormatted}
                      </div>
                      {product.avgUnitCostCrcFormatted && (
                        <div className="tabular-nums mt-0.5 text-[11px] text-muted">
                          Costo prom. {product.avgUnitCostCrcFormatted}
                        </div>
                      )}
                    </td>

                    <td
                      className="px-4 py-3.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditProductDrawer(product)}
                          className="btn-island btn-island-soft px-3 py-1.5 text-xs"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingProduct(product);
                          }}
                          className="btn-island btn-island-soft px-3 py-1.5 text-xs text-danger-fg"
                        >
                          Eliminar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <ProductFormDrawer
        open={isProductDrawerOpen}
        onClose={() => setIsProductDrawerOpen(false)}
        product={editingProduct}
        exchangeSellRate={exchangeSellRate}
        collections={collections}
        productTypes={productTypes}
        brands={brands}
      />

      <ProductDetailModal
        product={detailProduct}
        typeLabel={
          detailProduct
            ? (productTypeLabelByCode.get(detailProduct.productTypeCode) ??
              detailProduct.productTypeCode)
            : undefined
        }
        onClose={() => setDetailProduct(null)}
        onEdit={(product) => openEditProductDrawer(product)}
      />

      <Drawer
        open={deletingProduct !== null}
        onClose={() => {
          if (!deleteBusy) {
            setDeletingProduct(null);
            setDeleteError(null);
          }
        }}
        size="md"
        title="Eliminar producto"
        subtitle={deletingProduct ? `${deletingProduct.name} · ${deletingProduct.sku}` : undefined}
      >
        {deletingProduct && (
          <div className="space-y-4">
            <p className="text-sm text-ink">
              ¿Seguro que deseas eliminar <strong>{deletingProduct.name}</strong> del catálogo? Esta
              acción no se puede deshacer.
            </p>
            <p className="text-xs text-muted">
              Si el producto ya tiene compras, ventas o movimientos registrados, el sistema lo
              protegerá y podrás archivarlo desde Editar.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
              >
                {deleteError}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => {
                  setDeletingProduct(null);
                  setDeleteError(null);
                }}
                className="btn-island btn-island-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void confirmDeleteProduct()}
                className="btn-island btn-island-primary disabled:opacity-60"
              >
                {deleteBusy ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        )}
      </Drawer>
    </section>
  );
}
