'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import type { ManualAdjustmentMode } from '@/modules/inventory/types';
import {
  adjustProductStockAction,
  getProductMovementsAction,
  type FormActionResult,
} from './catalog-actions';
import type { InventoryMovementDto, ProductAdminDto } from './catalog-dto';

interface StockAdjustmentDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly product: ProductAdminDto | null;
}

const initialState: FormActionResult = { ok: false, error: null };

function StockAdjustmentInner({
  product,
  onClose,
}: {
  readonly product: ProductAdminDto;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(adjustProductStockAction, initialState);
  const [mode, setMode] = useState<ManualAdjustmentMode>('recount_adjustment');
  const [quantityInput, setQuantityInput] = useState<string>(String(product.stockQuantity));
  const [movements, setMovements] = useState<InventoryMovementDto[]>([]);
  const [isLoadingMovements, setIsLoadingMovements] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingMovements(true);

    getProductMovementsAction(product.id)
      .then((rows) => {
        if (!cancelled) {
          setMovements(rows);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingMovements(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [product.id, state.completedAt]);

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const projectedStock = useMemo(() => {
    const qty = Number.parseInt(quantityInput, 10);
    if (!Number.isFinite(qty)) return null;

    switch (mode) {
      case 'manual_in':
        return product.stockQuantity + qty;
      case 'sample_gift':
      case 'shrinkage':
        return product.stockQuantity - qty;
      case 'recount_adjustment':
        return qty;
    }
  }, [mode, quantityInput, product.stockQuantity]);

  return (
    <div className="space-y-6">
      <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-ink">{product.name}</p>
            <p className="tabular-nums text-xs text-muted">
              SKU {product.sku} · Mínimo alerta: {product.minStockAlert}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted">Actual</p>
            <p className="tabular-nums text-xl font-semibold text-ink">
              {product.stockQuantity}
            </p>
          </div>
        </div>
      </div>

      <form action={formAction} className="space-y-4">
        <input type="hidden" name="productId" value={product.id} />

        <div>
          <label htmlFor="adj-mode" className="block text-xs font-semibold text-muted">
            Tipo de movimiento
          </label>
          <div className="mt-1">
            <CustomSelect
              id="adj-mode"
              name="mode"
              value={mode}
              onChange={(val) => {
                const nextMode = val as ManualAdjustmentMode;
                setMode(nextMode);
                setQuantityInput(
                  nextMode === 'recount_adjustment' ? String(product.stockQuantity) : '1',
                );
              }}
              options={[
                { value: 'recount_adjustment', label: 'Conteo físico exacto' },
                { value: 'manual_in', label: 'Entrada manual (+)' },
                { value: 'sample_gift', label: 'Muestra / Regalo / Cortesía (-)' },
                { value: 'shrinkage', label: 'Merma / Daño / Pérdida (-)' },
              ]}
              ariaLabel="Tipo de movimiento"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="adj-quantity" className="block text-xs font-semibold text-muted">
              {mode === 'recount_adjustment' ? 'Cantidad contada real' : 'Cantidad de unidades'}
            </label>
            <input
              id="adj-quantity"
              name="quantity"
              type="number"
              min={mode === 'recount_adjustment' ? 0 : 1}
              step={1}
              required
              value={quantityInput}
              onChange={(event) => setQuantityInput(event.target.value)}
              className="input-precise tabular-nums mt-1"
            />
          </div>

          <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2">
            <p className="text-xs text-muted">Saldo resultante</p>
            <p
              className={`tabular-nums mt-1 text-base font-semibold ${
                projectedStock !== null && projectedStock < 0 ? 'text-danger-fg' : 'text-ink'
              }`}
            >
              {product.stockQuantity} → {projectedStock !== null ? projectedStock : '—'}
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="adj-reason" className="block text-xs font-semibold text-muted">
            Motivo del ajuste
          </label>
          <input
            id="adj-reason"
            name="reason"
            type="text"
            required
            minLength={3}
            placeholder="Ej. Conteo físico mensual o envío de muestra"
            className="input-precise mt-1"
          />
        </div>

        {state.error && (
          <div
            role="alert"
            className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs text-danger-fg"
          >
            {state.error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-island btn-island-soft">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending || (projectedStock !== null && projectedStock < 0)}
            className="btn-island btn-island-primary disabled:opacity-60"
          >
            {isPending ? 'Aplicando...' : 'Registrar movimiento'}
          </button>
        </div>
      </form>

      <section className="border-t border-border pt-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Historial reciente de movimientos
        </h3>

        {isLoadingMovements ? (
          <p className="mt-3 text-xs text-muted">Cargando historial de movimientos...</p>
        ) : movements.length === 0 ? (
          <p className="mt-3 text-xs text-muted">
            Sin movimientos registrados todavía para este producto.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {movements.map((mov) => (
              <li
                key={mov.id}
                className="rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2.5 text-xs"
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
      </section>
    </div>
  );
}

export function StockAdjustmentDrawer({
  open,
  onClose,
  product,
}: StockAdjustmentDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Ajustar existencias"
      subtitle={product ? `${product.name} · ${product.sku}` : undefined}
    >
      {product && (
        <StockAdjustmentInner
          key={product.id}
          product={product}
          onClose={onClose}
        />
      )}
    </Drawer>
  );
}
