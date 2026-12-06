'use client';

import Link from 'next/link';
import { useActionState, useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { Drawer } from '@/components/ui/drawer';
import { PresentationField } from '@/components/ui/presentation-field';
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
import type { ManualAdjustmentMode } from '@/modules/inventory/types';
import { BrandField } from './brand-field';
import {
  adjustProductStockAction,
  saveProductAction,
  type FormActionResult,
} from './catalog-actions';
import type { CatalogTaxonomyDto, ProductAdminDto } from './catalog-dto';

interface ProductFormDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

const initialState: FormActionResult = { ok: false, error: null };

function ProductFormInner({
  product,
  exchangeSellRate,
  collections,
  productTypes,
  brands,
  onClose,
}: {
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(saveProductAction, initialState);
  const [categoryCode, setCategoryCode] = useState<string>(
    product?.categoryCode ?? collections[0]?.code ?? 'BODY',
  );
  const [productTypeCode, setProductTypeCode] = useState<string>(
    product?.productTypeCode ?? '',
  );
  const [brand, setBrand] = useState<string>(product?.brand ?? '');
  const [presentation, setPresentation] = useState<string>(product?.presentation ?? '');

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

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Columna izquierda: identidad, clasificación y presentación */}
        <div className="space-y-3.5">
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="prod-sku" className="block text-xs font-semibold text-muted">
                Código SKU (opcional)
              </label>
              <input
                id="prod-sku"
                name="sku"
                type="text"
                defaultValue={product?.sku ?? ''}
                placeholder="Automático"
                className="input-precise tabular-nums mt-1 uppercase"
              />
            </div>

            <div>
              <label htmlFor="prod-barcode" className="block text-xs font-semibold text-muted">
                Código de barras (opcional)
              </label>
              <input
                id="prod-barcode"
                name="barcode"
                type="text"
                inputMode="numeric"
                defaultValue={product?.barcode ?? ''}
                placeholder="7501031311309"
                className="input-precise tabular-nums mt-1"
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

          <BrandField
            id="prod-brand"
            name="brand"
            value={brand}
            onChange={setBrand}
            brands={brands}
          />

          <div>
            <input type="hidden" name="presentation" value={presentation} />
            <PresentationField
              idPrefix="prod-pres"
              initialValue={product?.presentation}
              onChange={setPresentation}
            />
          </div>
        </div>

        {/* Columna derecha: precio/IVA, existencias, estado y descripción */}
        <div className="space-y-3.5">
          <div className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-3.5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-currency" className="block text-xs font-semibold text-muted">
                  Moneda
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
                  Modo IVA 13%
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

            <div className="rounded-[var(--input-radius)] border border-border bg-surface px-3 py-2 text-xs">
              <div className="flex items-center justify-between text-muted">
                <span>Neto {preview ? preview.net : '—'} · IVA 13% {preview ? preview.vat : '—'}</span>
                <span className="tabular-nums font-semibold text-ink">
                  {preview ? preview.gross : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {!product ? (
              <div>
                <label
                  htmlFor="prod-initial-stock"
                  className="block text-xs font-semibold text-muted"
                >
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
                  {product.stockQuantity} uds.{' '}
                  <span className="text-xs font-normal text-muted">(pestaña Cambiar stock)</span>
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

            <label className="mt-5 flex cursor-pointer items-center gap-2 rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2 text-xs font-medium text-ink">
              <input
                type="checkbox"
                name="published"
                defaultChecked={product?.published ?? false}
                className="h-4 w-4 accent-primary"
              />
              <span>Visible en tienda</span>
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
              placeholder="Notas olfativas, ingredientes clave o detalle..."
              className="input-precise mt-1"
            />
          </div>
        </div>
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

function ProductStockTab({
  product,
  onClose,
}: {
  readonly product: ProductAdminDto;
  readonly onClose: () => void;
}) {
  const [state, formAction, isPending] = useActionState(adjustProductStockAction, initialState);
  const [mode, setMode] = useState<ManualAdjustmentMode>('recount_adjustment');
  const [quantityInput, setQuantityInput] = useState<string>(String(product.stockQuantity));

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
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="productId" value={product.id} />

      <div className="flex items-center justify-between gap-3 rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
        <div>
          <p className="text-sm font-semibold text-ink">{product.name}</p>
          <p className="tabular-nums text-xs text-muted">
            SKU {product.sku} · Alerta mínima: {product.minStockAlert}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted">Stock actual</p>
          <p className="tabular-nums text-2xl font-semibold text-ink">{product.stockQuantity}</p>
        </div>
      </div>

      <div>
        <label htmlFor="edit-adj-mode" className="block text-xs font-semibold text-muted">
          Tipo de movimiento
        </label>
        <div className="mt-1">
          <CustomSelect
            id="edit-adj-mode"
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
          <label htmlFor="edit-adj-qty" className="block text-xs font-semibold text-muted">
            {mode === 'recount_adjustment' ? 'Cantidad contada real' : 'Cantidad de unidades'}
          </label>
          <input
            id="edit-adj-qty"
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
        <label htmlFor="edit-adj-reason" className="block text-xs font-semibold text-muted">
          Motivo del ajuste
        </label>
        <input
          id="edit-adj-reason"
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

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <button type="button" onClick={onClose} className="btn-island btn-island-soft">
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending || (projectedStock !== null && projectedStock < 0)}
          className="btn-island btn-island-primary disabled:opacity-60"
        >
          {isPending ? 'Aplicando...' : 'Registrar cambio de stock'}
        </button>
      </div>
    </form>
  );
}

function ProductModalContent({
  product,
  exchangeSellRate,
  collections,
  productTypes,
  brands,
  onClose,
}: {
  readonly product: ProductAdminDto | null;
  readonly exchangeSellRate: string;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
  readonly onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<'details' | 'stock'>('details');

  return (
    <div className="space-y-4">
      {product && (
        <div role="tablist" aria-label="Sección de edición" className="flex items-center gap-2 border-b border-border pb-3">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'details'}
            onClick={() => setActiveTab('details')}
            className={`btn-island px-3.5 py-1.5 text-xs ${
              activeTab === 'details' ? 'btn-island-primary' : 'btn-island-soft'
            }`}
          >
            Datos del producto
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stock'}
            onClick={() => setActiveTab('stock')}
            className={`btn-island px-3.5 py-1.5 text-xs ${
              activeTab === 'stock' ? 'btn-island-primary' : 'btn-island-soft'
            }`}
          >
            Cambiar stock ({product.stockQuantity})
          </button>
        </div>
      )}

      {activeTab === 'stock' && product ? (
        <ProductStockTab product={product} onClose={onClose} />
      ) : (
        <ProductFormInner
          product={product}
          exchangeSellRate={exchangeSellRate}
          collections={collections}
          productTypes={productTypes}
          brands={brands}
          onClose={onClose}
        />
      )}
    </div>
  );
}

export function ProductFormDrawer({
  open,
  onClose,
  product,
  exchangeSellRate,
  collections,
  productTypes,
  brands,
}: ProductFormDrawerProps) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="xl"
      title={product ? 'Editar producto' : 'Nuevo producto'}
      subtitle={
        product
          ? `SKU ${product.sku} · Producto terminado con IVA 13%`
          : 'Registra un SKU de producto terminado para inventario y ventas'
      }
    >
      <ProductModalContent
        key={product?.id ?? 'new-product'}
        product={product}
        exchangeSellRate={exchangeSellRate}
        collections={collections}
        productTypes={productTypes}
        brands={brands}
        onClose={onClose}
      />
    </Drawer>
  );
}
