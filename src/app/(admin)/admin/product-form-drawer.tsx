'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { brandConfig } from '@/brand/config';
import { Drawer } from '@/components/ui/drawer';
import {
  calculateVatFromNet,
  convertMoney,
  extractVatFromGross,
  formatMoney,
  STANDARD_CR_VAT_BPS,
  toMinorUnits,
  type CurrencyCode,
} from '@/core/money';
import type { PriceInputMode, ProductStatus } from '@/modules/catalog/types';
import { saveProductAction, type FormActionResult } from './catalog-actions';
import type { ProductAdminDto } from './catalog-dto';

interface ProductFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
}

const initialState: FormActionResult = { ok: false, error: null };

function ProductFormInner({
  product,
  exchangeSellRate,
  onClose,
}: {
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(saveProductAction, initialState);
  const [currency, setCurrency] = useState<CurrencyCode>(product?.currency ?? 'CRC');
  const [priceMajor, setPriceMajor] = useState<string>(product?.priceGrossMajor ?? '');
  const [priceInputMode, setPriceInputMode] = useState<PriceInputMode>('gross_vat_included');
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? 'active');

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const preview = useMemo(() => {
    const trimmed = priceMajor.trim();
    if (!trimmed) return null;

    try {
      const minor = toMinorUnits(trimmed, currency);
      if (minor < 0n) return null;

      const breakdown =
        priceInputMode === 'gross_vat_included'
          ? extractVatFromGross(minor, currency, STANDARD_CR_VAT_BPS)
          : calculateVatFromNet(minor, currency, STANDARD_CR_VAT_BPS);

      const altCurrency: CurrencyCode = currency === 'CRC' ? 'USD' : 'CRC';
      const altGross = convertMoney(
        breakdown.grossMinor,
        currency,
        altCurrency,
        exchangeSellRate,
      );

      return {
        net: formatMoney(breakdown.netMinor, currency),
        vat: formatMoney(breakdown.vatMinor, currency),
        gross: formatMoney(breakdown.grossMinor, currency),
        altGross: formatMoney(altGross, altCurrency),
      };
    } catch {
      return null;
    }
  }, [priceMajor, currency, priceInputMode, exchangeSellRate]);

  return (
    <form action={formAction} className="space-y-4">
      {product && <input type="hidden" name="id" value={product.id} />}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="prod-name" className="block text-xs font-semibold text-muted">
            Nombre del producto
          </label>
          <input
            id="prod-name"
            name="name"
            type="text"
            required
            defaultValue={product?.name ?? ''}
            placeholder="Ej. Colonia Botánica"
            className="input-precise mt-1"
          />
        </div>

        <div>
          <label htmlFor="prod-sku" className="block text-xs font-semibold text-muted">
            Código SKU
          </label>
          <input
            id="prod-sku"
            name="sku"
            type="text"
            required
            defaultValue={product?.sku ?? ''}
            placeholder="AU-BODY-001"
            className="input-precise tabular-nums mt-1 uppercase"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="prod-category" className="block text-xs font-semibold text-muted">
            Línea / Colección
          </label>
          <select
            id="prod-category"
            name="categoryCode"
            defaultValue={product?.categoryCode ?? brandConfig.collections[0]?.code ?? 'BODY'}
            className="input-precise mt-1"
          >
            {brandConfig.collections.map((collection) => (
              <option key={collection.code} value={collection.code}>
                {collection.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="prod-presentation" className="block text-xs font-semibold text-muted">
            Presentación
          </label>
          <input
            id="prod-presentation"
            name="presentation"
            type="text"
            defaultValue={product?.presentation ?? ''}
            placeholder="Ej. 100 ml · 220 g"
            className="input-precise mt-1"
          />
        </div>
      </div>

      <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-currency" className="block text-xs font-semibold text-muted">
              Moneda de precio
            </label>
            <select
              id="prod-currency"
              name="currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value as CurrencyCode)}
              className="input-precise mt-1"
            >
              <option value="CRC">Colones (CRC ₡)</option>
              <option value="USD">Dólares (USD $)</option>
            </select>
          </div>

          <div>
            <label htmlFor="prod-price-mode" className="block text-xs font-semibold text-muted">
              Modo de ingreso (IVA 13%)
            </label>
            <select
              id="prod-price-mode"
              name="priceInputMode"
              value={priceInputMode}
              onChange={(event) => setPriceInputMode(event.target.value as PriceInputMode)}
              className="input-precise mt-1"
            >
              <option value="gross_vat_included">IVA 13% incluido</option>
              <option value="net_plus_vat">Neto + 13% IVA</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="prod-price" className="block text-xs font-semibold text-muted">
            Precio de venta ({currency})
          </label>
          <input
            id="prod-price"
            name="priceMajor"
            type="text"
            inputMode="decimal"
            required
            value={priceMajor}
            onChange={(event) => setPriceMajor(event.target.value)}
            placeholder={currency === 'CRC' ? '12500.00' : '25.00'}
            className="input-precise tabular-nums mt-1"
          />
        </div>

        <div className="rounded-[var(--input-radius)] border border-border bg-surface px-3 py-2.5 text-xs">
          <div className="flex items-center justify-between text-muted">
            <span>Neto sin IVA</span>
            <span className="tabular-nums">{preview ? preview.net : '—'}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-muted">
            <span>IVA 13%</span>
            <span className="tabular-nums">{preview ? preview.vat : '—'}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between border-t border-border pt-1.5 font-semibold text-ink">
            <span>Precio final al consumidor</span>
            <span className="tabular-nums">
              {preview ? `${preview.gross} (${preview.altGross})` : '—'}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {!product ? (
          <div>
            <label htmlFor="prod-initial-stock" className="block text-xs font-semibold text-muted">
              Existencias iniciales
            </label>
            <input
              id="prod-initial-stock"
              name="initialStock"
              type="number"
              min={0}
              step={1}
              defaultValue={0}
              className="input-precise tabular-nums mt-1"
            />
          </div>
        ) : (
          <div>
            <p className="block text-xs font-semibold text-muted">Stock actual</p>
            <p className="tabular-nums mt-2 text-sm font-semibold text-ink">
              {product.stockQuantity} unidades (editar vía Kardex)
            </p>
          </div>
        )}

        <div>
          <label htmlFor="prod-min-stock" className="block text-xs font-semibold text-muted">
            Alerta de stock mínimo
          </label>
          <input
            id="prod-min-stock"
            name="minStockAlert"
            type="number"
            min={0}
            step={1}
            defaultValue={product?.minStockAlert ?? 5}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="prod-status" className="block text-xs font-semibold text-muted">
            Estado operativo
          </label>
          <select
            id="prod-status"
            name="status"
            value={status}
            onChange={(event) => setStatus(event.target.value as ProductStatus)}
            className="input-precise mt-1"
          >
            <option value="active">Activo</option>
            <option value="draft">Borrador</option>
            <option value="archived">Archivado</option>
          </select>
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-2.5 rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2 text-xs font-medium text-ink">
          <input
            type="checkbox"
            name="published"
            defaultChecked={product?.published ?? false}
            className="h-4 w-4 accent-primary"
          />
          <span>Visible en tienda pública (Etapa 2)</span>
        </label>
      </div>

      <div>
        <label htmlFor="prod-description" className="block text-xs font-semibold text-muted">
          Descripción breve (opcional)
        </label>
        <textarea
          id="prod-description"
          name="description"
          rows={2}
          defaultValue={product?.description ?? ''}
          placeholder="Notas olfativas, ingredientes clave o detalle de presentación..."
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

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <button type="button" onClick={onClose} className="btn-island btn-island-soft">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="btn-island btn-island-primary disabled:opacity-60"
        >
          {isPending ? 'Guardando...' : product ? 'Guardar cambios' : 'Crear producto'}
        </button>
      </div>
    </form>
  );
}

export function ProductFormDrawer({
  open,
  onClose,
  product,
  exchangeSellRate,
}: ProductFormDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={product ? 'Editar producto' : 'Nuevo producto'}
      subtitle={
        product
          ? `SKU ${product.sku} · Producto terminado con IVA 13%`
          : 'Registra un SKU de producto terminado para inventario y ventas'
      }
    >
      <ProductFormInner
        key={product?.id ?? 'new-product'}
        product={product}
        exchangeSellRate={exchangeSellRate}
        onClose={onClose}
      />
    </Drawer>
  );
}
