'use client';

import { useMemo, useState } from 'react';
import { brandConfig } from '@/brand/config';
import type { InventorySummary } from '@/modules/inventory/types';
import type { ProductAdminDto } from './catalog-dto';
import { ProductFormDrawer } from './product-form-drawer';
import { StockAdjustmentDrawer } from './stock-adjustment-drawer';

interface CatalogInventoryWorkspaceProps {
  readonly products: readonly ProductAdminDto[];
  readonly summary: InventorySummary;
  readonly exchangeSellRate: string;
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
}: CatalogInventoryWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [isProductDrawerOpen, setIsProductDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductAdminDto | null>(null);
  const [stockDrawerProduct, setStockDrawerProduct] = useState<ProductAdminDto | null>(null);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((item) => {
      if (categoryFilter !== 'ALL' && item.categoryCode !== categoryFilter) {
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
        const haystack = [item.name, item.sku, item.categoryCode, item.presentation]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(term)) {
          return false;
        }
      }

      return true;
    });
  }, [products, search, categoryFilter, statusFilter]);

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Catálogo e Inventario
          </h1>
          <p className="mt-1 text-sm text-muted">
            Producto terminado con precios en CRC/USD (IVA 13%) y trazabilidad en Kardex.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewProductDrawer}
          className="btn-island btn-island-primary"
        >
          <span>+ Nuevo producto</span>
        </button>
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

      {/* Filtros operativos */}
      <div className="grid gap-3 md:grid-cols-[1fr_200px_220px]">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por nombre, SKU o presentación..."
          aria-label="Buscar producto"
          className="input-precise"
        />

        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          aria-label="Filtrar por línea"
          className="input-precise"
        >
          <option value="ALL">Todas las líneas</option>
          {brandConfig.collections.map((collection) => (
            <option key={collection.code} value={collection.code}>
              {collection.code}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          aria-label="Filtrar por estado"
          className="input-precise"
        >
          <option value="all">Estado: Todos</option>
          <option value="low_or_out">Stock bajo / Agotados</option>
          <option value="active">Solo activos</option>
          <option value="draft">Solo borradores</option>
          <option value="published">Visibles en tienda</option>
        </select>
      </div>

      {/* Tabla Editorial Operativa Limpia (Opción A) */}
      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {products.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Tu catálogo aún está vacío
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Registra tu primer producto terminado con su SKU, precio con IVA 13% y existencias
              iniciales para comenzar a operar.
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
                <th className="px-4 py-3 font-semibold">SKU</th>
                <th className="px-4 py-3 font-semibold">Línea</th>
                <th className="px-4 py-3 font-semibold">Existencias</th>
                <th className="px-4 py-3 text-right font-semibold">Precio (IVA 13% inc.)</th>
                <th className="px-4 py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredProducts.map((product) => {
                const badge = stockBadgeMap[product.stockStatus];
                return (
                  <tr key={product.id} className="hover:bg-canvas/70">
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

                    <td className="tabular-nums px-4 py-3.5 text-xs font-medium text-ink">
                      {product.sku}
                    </td>

                    <td className="px-4 py-3.5 text-xs font-medium text-muted">
                      {product.categoryCode}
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
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setStockDrawerProduct(product)}
                          className="btn-island btn-island-soft px-3 py-1.5 text-xs"
                        >
                          Ajustar stock
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditProductDrawer(product)}
                          className="btn-island btn-island-soft px-3 py-1.5 text-xs"
                        >
                          Editar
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
      />

      <StockAdjustmentDrawer
        open={stockDrawerProduct !== null}
        onClose={() => setStockDrawerProduct(null)}
        product={stockDrawerProduct}
      />
    </section>
  );
}
