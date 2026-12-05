'use client';

import Link from 'next/link';
import { useActionState, useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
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
import {
  formatPresentation,
  parsePresentation,
  type PresentationUnitMode,
} from '@/modules/catalog/presentation';
import { saveProductAction, type FormActionResult } from './catalog-actions';
import type { CatalogTaxonomyDto, ProductAdminDto } from './catalog-dto';

interface ProductFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
}

const initialState: FormActionResult = { ok: false, error: null };

function ProductFormInner({
  product,
  exchangeSellRate,
  collections,
  productTypes,
  onClose,
}: {
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(saveProductAction, initialState);
  const [categoryCode, setCategoryCode] = useState<string>(
    product?.categoryCode ?? collections[0]?.code ?? 'BODY',
  );
  const [productTypeCode, setProductTypeCode] = useState<string>(
    product?.productTypeCode ?? '',
  );
  const initialPresentation = useMemo(
    () => parsePresentation(product?.presentation),
    [product?.presentation],
  );
  const [presentationMode, setPresentationMode] = useState<PresentationUnitMode>(
    initialPresentation.mode,
  );
  const [mlValue, setMlValue] = useState<string>(initialPresentation.mlValue);
  const [ozValue, setOzValue] = useState<string>(initialPresentation.ozValue);
  const [otherPresentation, setOtherPresentation] = useState<string>(
    initialPresentation.otherValue,
  );
  const computedPresentation = useMemo(
    () =>
      formatPresentation({
        mode: presentationMode,
        mlValue,
        ozValue,
        otherValue: otherPresentation,
      }) ?? '',
    [presentationMode, mlValue, ozValue, otherPresentation],
  );

  const [currency, setCurrency] = useState<CurrencyCode>(product?.currency ?? 'CRC');
  const [priceMajor, setPriceMajor] = useState<string>(product?.priceGrossMajor ?? '');
  const [priceInputMode, setPriceInputMode] = useState<PriceInputMode>('gross_vat_included');
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? 'active');

  useEffect(() => {
    if (state.ok && state.completedAt) {
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  const collectionOptions = useMemo(
    () =>
      collections.map((col) => ({
        value: col.code,
        label: col.label,
      })),
    [collections],
  );

  const productTypeOptions = useMemo(
    () => [
      { value: '', label: 'Sin tipo asignado' },
      ...productTypes.map((type) => ({
        value: type.code,
        label: type.label,
      })),
    ],
    [productTypes],
  );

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
          <div className="mt-1">
            <CustomSelect
              id="prod-category"
              name="categoryCode"
              value={categoryCode}
              onChange={setCategoryCode}
              options={collectionOptions}
              ariaLabel="Línea o colección"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="prod-type" className="block text-xs font-semibold text-muted">
              Categoría / Tipo
            </label>
            <Link
              href="/admin/catalogos"
              onClick={onClose}
              className="text-[11px] font-semibold text-primary hover:underline"
            >
              + Nuevo
            </Link>
          </div>
          <div className="mt-1">
            <CustomSelect
              id="prod-type"
              name="productTypeCode"
              value={productTypeCode}
              onChange={setProductTypeCode}
              options={productTypeOptions}
              ariaLabel="Categoría o tipo de producto"
            />
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="prod-brand" className="block text-xs font-semibold text-muted">
          Marca
        </label>
        <input
          id="prod-brand"
          name="brand"
          type="text"
          defaultValue={product?.brand ?? ''}
          placeholder="Ej. Bath & Body Works, Sol de Janeiro, Auremar..."
          className="input-precise mt-1"
        />
      </div>

      <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-3.5 space-y-3">
        <input type="hidden" name="presentation" value={computedPresentation} />

        <div className="flex items-center justify-between gap-2">
          <label htmlFor="prod-pres-mode" className="block text-xs font-semibold text-muted">
            Presentación
          </label>
          {computedPresentation && (
            <span className="tabular-nums text-xs font-semibold text-ink">
              {computedPresentation}
            </span>
          )}
        </div>

        <CustomSelect
          id="prod-pres-mode"
          value={presentationMode}
          onChange={(val) => setPresentationMode(val as PresentationUnitMode)}
          options={[
            { value: 'ml', label: 'Mililitros (ml)' },
            { value: 'oz', label: 'Onzas (oz)' },
            { value: 'both', label: 'Ambas (ml y oz)' },
            { value: 'other', label: 'Otra unidad (g, unidad, set...)' },
          ]}
          ariaLabel="Unidad de presentación"
        />

        {presentationMode === 'ml' && (
          <div>
            <label htmlFor="prod-pres-ml" className="block text-xs text-muted">
              Contenido en ml
            </label>
            <input
              id="prod-pres-ml"
              type="text"
              inputMode="decimal"
              value={mlValue}
              onChange={(event) => setMlValue(event.target.value)}
              placeholder="Ej. 100"
              className="input-precise tabular-nums mt-1"
            />
          </div>
        )}

        {presentationMode === 'oz' && (
          <div>
            <label htmlFor="prod-pres-oz" className="block text-xs text-muted">
              Contenido en oz
            </label>
            <input
              id="prod-pres-oz"
              type="text"
              inputMode="decimal"
              value={ozValue}
              onChange={(event) => setOzValue(event.target.value)}
              placeholder="Ej. 3.4"
              className="input-precise tabular-nums mt-1"
            />
          </div>
        )}

        {presentationMode === 'both' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-pres-both-ml" className="block text-xs text-muted">
                Mililitros (ml)
              </label>
              <input
                id="prod-pres-both-ml"
                type="text"
                inputMode="decimal"
                value={mlValue}
                onChange={(event) => setMlValue(event.target.value)}
                placeholder="Ej. 236"
                className="input-precise tabular-nums mt-1"
              />
            </div>
            <div>
              <label htmlFor="prod-pres-both-oz" className="block text-xs text-muted">
                Onzas (oz)
              </label>
              <input
                id="prod-pres-both-oz"
                type="text"
                inputMode="decimal"
                value={ozValue}
                onChange={(event) => setOzValue(event.target.value)}
                placeholder="Ej. 8"
                className="input-precise tabular-nums mt-1"
              />
            </div>
          </div>
        )}

        {presentationMode === 'other' && (
          <div>
            <label htmlFor="prod-pres-other" className="block text-xs text-muted">
              Presentación personalizada
            </label>
            <input
              id="prod-pres-other"
              type="text"
              value={otherPresentation}
              onChange={(event) => setOtherPresentation(event.target.value)}
              placeholder="Ej. 220 g · Unidad · Set x3"
              className="input-precise mt-1"
            />
          </div>
        )}
      </div>

      <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-currency" className="block text-xs font-semibold text-muted">
              Moneda de precio
            </label>
            <div className="mt-1">
              <CustomSelect
                id="prod-currency"
                name="currency"
                value={currency}
                onChange={(val) => setCurrency(val as CurrencyCode)}
                options={[
                  { value: 'CRC', label: 'Colones (CRC ₡)' },
                  { value: 'USD', label: 'Dólares (USD $)' },
                ]}
                ariaLabel="Moneda de precio"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prod-price-mode" className="block text-xs font-semibold text-muted">
              Modo de ingreso (IVA 13%)
            </label>
            <div className="mt-1">
              <CustomSelect
                id="prod-price-mode"
                name="priceInputMode"
                value={priceInputMode}
                onChange={(val) => setPriceInputMode(val as PriceInputMode)}
                options={[
                  { value: 'gross_vat_included', label: 'IVA 13% incluido' },
                  { value: 'net_plus_vat', label: 'Neto + 13% IVA' },
                ]}
                ariaLabel="Modo de ingreso de precio"
              />
            </div>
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
              {product.stockQuantity} unidades (editar vía Ajuste de stock)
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
          <div className="mt-1">
            <CustomSelect
              id="prod-status"
              name="status"
              value={status}
              onChange={(val) => setStatus(val as ProductStatus)}
              options={[
                { value: 'active', label: 'Activo' },
                { value: 'draft', label: 'Borrador' },
                { value: 'archived', label: 'Archivado' },
              ]}
              ariaLabel="Estado operativo"
            />
          </div>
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
  collections,
  productTypes,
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
        collections={collections}
        productTypes={productTypes}
        onClose={onClose}
      />
    </Drawer>
  );
}
