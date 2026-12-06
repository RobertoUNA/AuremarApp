'use client';

import { useEffect, useState } from 'react';
import { Drawer } from '@/components/ui/drawer';
import { getProductMovementsAction } from './catalog-actions';
import type { InventoryMovementDto, ProductAdminDto } from './catalog-dto';

interface ProductDetailModalProps {
  readonly product: ProductAdminDto | null;
  readonly typeLabel?: string;
  readonly onClose: () => void;
  readonly onEdit: (product: ProductAdminDto) => void;
}

const stockBadgeMap = {
  in_stock: { label: 'En stock', className: 'badge-success' },
  low_stock: { label: 'Stock bajo', className: 'badge-warning' },
  out_of_stock: { label: 'Agotado', className: 'badge-danger' },
} as const;

const statusLabelMap = {
  active: 'Activo',
  draft: 'Borrador',
  archived: 'Archivado',
} as const;

function ProductDetailInner({
  product,
  typeLabel,
  onEdit,
}: {
  readonly product: ProductAdminDto;
  readonly typeLabel?: string;
  readonly onEdit: (product: ProductAdminDto) => void;
}) {
  const [activeTab, setActiveTab] = useState<'info' | 'history'>('info');
  const [movements, setMovements] = useState<InventoryMovementDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (activeTab !== 'history' || loaded) return;
    let cancelled = false;
    setLoading(true);
    getProductMovementsAction(product.id)
      .then((rows) => {
        if (!cancelled) {
          setMovements(rows);
          setLoaded(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, loaded, product.id]);

  const badge = stockBadgeMap[product.stockStatus];

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Secciones de detalle del producto"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            onClick={() => setActiveTab('info')}
            className={`btn-island px-3.5 py-1.5 text-xs ${
              activeTab === 'info' ? 'btn-island-primary' : 'btn-island-soft'
            }`}
          >
            Ficha del producto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            onClick={() => setActiveTab('history')}
            className={`btn-island px-3.5 py-1.5 text-xs ${
              activeTab === 'history' ? 'btn-island-primary' : 'btn-island-soft'
            }`}
          >
            Historial de movimientos
          </button>
        </div>

        <button
          type="button"
          onClick={() => onEdit(product)}
          className="btn-island btn-island-soft px-3.5 py-1.5 text-xs"
        >
          Editar producto
        </button>
      </div>

      {activeTab === 'info' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Precio venta (IVA 13%)
              </p>
              <p className="tabular-nums mt-1 text-xl font-semibold text-ink">
                {product.priceGrossFormatted}
              </p>
              <p className="tabular-nums mt-0.5 text-xs text-muted">
                {product.referenceAltGrossFormatted} · Neto {product.priceNetFormatted}
              </p>
            </div>

            <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Existencias actuales
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="tabular-nums text-xl font-semibold text-ink">
                  {product.stockQuantity}
                </span>
                <span className={`badge-semantic ${badge.className}`}>{badge.label}</span>
              </div>
              <p className="tabular-nums mt-0.5 text-xs text-muted">
                Alerta mínima: {product.minStockAlert} uds.
              </p>
            </div>

            <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Costos registrados
              </p>
              <p className="tabular-nums mt-1 text-base font-semibold text-ink">
                {product.avgUnitCostCrcFormatted || 'Sin compras'}
              </p>
              <p className="tabular-nums mt-0.5 text-xs text-muted">
                {product.lastUnitCostCrcFormatted
                  ? `Último: ${product.lastUnitCostCrcFormatted}`
                  : 'Costo promedio ponderado'}
              </p>
            </div>
          </div>

          <dl className="grid gap-3 rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-semibold text-muted">SKU</dt>
              <dd className="tabular-nums mt-0.5 font-mono text-ink">{product.sku}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Código de barras</dt>
              <dd className="tabular-nums mt-0.5 font-mono text-ink">{product.barcode || '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Marca</dt>
              <dd className="mt-0.5 text-ink">{product.brand || '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Presentación</dt>
              <dd className="mt-0.5 text-ink">{product.presentation || '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Línea / Colección</dt>
              <dd className="mt-0.5 text-ink">{product.categoryCode}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Categoría / Tipo</dt>
              <dd className="mt-0.5 text-ink">{typeLabel || product.productTypeCode || '—'}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Estado</dt>
              <dd className="mt-0.5 text-ink">{statusLabelMap[product.status]}</dd>
            </div>
            <div>
              <dt className="font-semibold text-muted">Visibilidad en tienda</dt>
              <dd className="mt-0.5 text-ink">{product.published ? 'Visible' : 'Oculto'}</dd>
            </div>
            {product.description && (
              <div className="sm:col-span-2">
                <dt className="font-semibold text-muted">Descripción</dt>
                <dd className="mt-0.5 text-ink">{product.description}</dd>
              </div>
            )}
          </dl>
        </div>
      ) : (
        <div>
          {loading ? (
            <p className="py-6 text-center text-xs text-muted">
              Cargando historial de movimientos...
            </p>
          ) : movements.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">
              Sin movimientos registrados todavía para este producto.
            </p>
          ) : (
            <ul className="space-y-2">
              {movements.map((mov) => (
                <li
                  key={mov.id}
                  className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{mov.movementLabel}</span>
                    <span
                      className={`tabular-nums font-semibold ${
                        mov.quantityDelta >= 0 ? 'text-success-fg' : 'text-danger-fg'
                      }`}
                    >
                      {mov.quantityDelta >= 0 ? `+${mov.quantityDelta}` : mov.quantityDelta} (Saldo:{' '}
                      {mov.resultingStock})
                    </span>
                  </div>
                  <p className="mt-1 text-muted">{mov.reason}</p>
                  <p className="tabular-nums mt-1 text-[11px] text-muted">
                    {mov.createdAtFormatted}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ProductDetailModal({
  product,
  typeLabel,
  onClose,
  onEdit,
}: ProductDetailModalProps) {
  return (
    <Drawer
      open={product !== null}
      onClose={onClose}
      size="xl"
      title={product?.name ?? 'Detalle del producto'}
      subtitle={product ? `SKU ${product.sku}${product.brand ? ` · ${product.brand}` : ''}` : undefined}
    >
      {product && (
        <ProductDetailInner
          key={product.id}
          product={product}
          typeLabel={typeLabel}
          onEdit={(p) => {
            onClose();
            onEdit(p);
          }}
        />
      )}
    </Drawer>
  );
}
