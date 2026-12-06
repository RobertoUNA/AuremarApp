'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CustomSelect } from '@/components/ui/custom-select';
import { PresentationField } from '@/components/ui/presentation-field';
import type { ExpenseCategory, ExpensePaymentMethod, LineDestination } from '@/modules/ingestion';
import { BrandField } from '../../brand-field';
import type { CatalogTaxonomyDto } from '../../catalog-dto';
import type {
  ImportDraftDto,
  ImportLineAdminDto,
  ImportProductOptionDto,
} from '../../ingestion-dto';
import {
  acknowledgeImportAlertAction,
  assignImportProductAction,
  resetImportLineAction,
  saveImportDraftAction,
  setImportDestinationAction,
} from '../../ingestion-actions';

const DESTINATION_OPTIONS = [
  { value: 'inventory', label: 'Inventario (producto terminado)' },
  { value: 'personal', label: 'Uso personal / no negocio' },
  { value: 'operating_expense', label: 'Gasto operativo' },
] as const;

const EXPENSE_CATEGORY_OPTIONS = [
  { value: 'packaging', label: 'Empaque / packaging' },
  { value: 'shipping', label: 'Envíos / mensajería' },
  { value: 'marketing', label: 'Pauta / marketing' },
  { value: 'platform', label: 'Plataforma / comisiones' },
  { value: 'royalties', label: 'Regalías' },
  { value: 'other', label: 'Otro' },
] as const;

const PAYMENT_OPTIONS = [
  { value: 'sinpe_movil', label: 'SINPE Móvil' },
  { value: 'bank_transfer', label: 'Transferencia' },
  { value: 'cash', label: 'Efectivo' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'other', label: 'Otro' },
] as const;

const MATCH_LABEL: Record<ImportLineAdminDto['matchStatus'], string> = {
  matched: 'Coincide con producto',
  new: 'Producto nuevo',
  needs_review: 'Requiere revisión',
};

interface ImportLineCardProps {
  readonly batchId: string;
  readonly line: ImportLineAdminDto;
  readonly editable: boolean;
  readonly products: readonly ImportProductOptionDto[];
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

export function ImportLineCard({
  batchId,
  line,
  editable,
  products,
  collections,
  productTypes,
  brands,
}: ImportLineCardProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [destination, setDestination] = useState<LineDestination>(line.destination);
  const [expenseCategory, setExpenseCategory] = useState<string>(line.expenseCategory ?? '');
  const [paymentMethod, setPaymentMethod] = useState<string>(
    line.expensePaymentMethod ?? 'other',
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    line.productId ?? line.suggestions[0]?.productId ?? '',
  );
  const [changingProduct, setChangingProduct] = useState<boolean>(!line.productId);

  // Sincroniza controles cuando la línea se actualiza o revierte desde el servidor.
  useEffect(() => {
    setDestination(line.destination);
    setExpenseCategory(line.expenseCategory ?? '');
    setPaymentMethod(line.expensePaymentMethod ?? 'other');
    setSelectedProductId(line.productId ?? line.suggestions[0]?.productId ?? '');
    if (!line.productId) {
      setChangingProduct(true);
    }
  }, [
    line.destination,
    line.expenseCategory,
    line.expensePaymentMethod,
    line.productId,
    line.suggestions,
  ]);

  async function run(
    action: () => Promise<{ ok: boolean; error: string | null }>,
    successMessage?: string,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      if (successMessage) setFeedback(successMessage);
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  }

  function changeDestination(value: string) {
    const next = value as LineDestination;
    setDestination(next);
    if (next === 'operating_expense') return;
    void run(
      () => setImportDestinationAction(batchId, line.id, next),
      next === 'personal' ? 'Marcada como uso personal.' : 'Destino actualizado a inventario.',
    );
  }

  function applyExpense() {
    if (!expenseCategory) {
      setError('Selecciona una categoría de gasto.');
      return;
    }
    void run(
      () =>
        setImportDestinationAction(batchId, line.id, 'operating_expense', {
          expenseCategory: expenseCategory as ExpenseCategory,
          paymentMethod: paymentMethod as ExpensePaymentMethod,
        }),
      'Gasto operativo guardado.',
    );
  }

  async function assignProduct() {
    if (!selectedProductId) {
      setError('Selecciona un producto existente.');
      return;
    }
    const ok = await run(
      () => assignImportProductAction(batchId, line.id, selectedProductId),
      'Producto asignado y guardado.',
    );
    if (ok) setChangingProduct(false);
  }

  function createDraft() {
    void run(
      () => saveImportDraftAction(batchId, line.id, {}),
      'Borrador de producto nuevo abierto.',
    );
  }

  async function resetLine() {
    const ok = await run(
      () => resetImportLineAction(batchId, line.id),
      'Línea revertida a los datos originales del archivo.',
    );
    if (ok) setChangingProduct(true);
  }

  const productOptions = products.map((product) => ({
    value: product.id,
    label: `${product.name} (${product.sku})${product.barcode ? ` · ${product.barcode}` : ''}`,
  }));

  return (
    <article className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            Fila {line.rowNumber} · {MATCH_LABEL[line.matchStatus]}
          </p>
          <p className="mt-0.5 font-semibold text-ink">{line.productNameRaw}</p>
          <p className="mt-0.5 text-xs text-muted">
            {line.barcode ? `Código ${line.barcode}` : 'Sin código de barras'} ·{' '}
            {line.sku ? `SKU ${line.sku}` : 'Sin SKU'}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5 text-right">
          <div>
            <p className="tabular-nums text-sm text-ink">
              {line.quantity} × {line.unitCostFormatted}
            </p>
            <p className="tabular-nums font-semibold text-ink">{line.lineTotalFormatted}</p>
            <p className="tabular-nums text-[11px] text-muted">{line.lineTotalCrcFormatted}</p>
            <span className="badge-semantic badge-neutral mt-1 inline-block">{line.taxLabel}</span>
          </div>
          {editable && (
            <button
              type="button"
              onClick={resetLine}
              disabled={busy}
              title="Deshace los cambios en esta línea y vuelve al estado original del archivo"
              className="btn-island btn-island-soft px-2.5 py-1 text-[11px] disabled:opacity-60"
            >
              ↺ Revertir línea
            </button>
          )}
        </div>
      </header>

      {feedback && (
        <p
          role="status"
          className="mt-3 rounded-[var(--input-radius)] border border-success-border bg-success-bg px-3 py-1.5 text-xs font-medium text-success-fg"
        >
          ✓ {feedback}
        </p>
      )}

      {(line.issues.length > 0 || line.blockers.length > 0) && (
        <ul className="mt-3 space-y-1.5 text-xs">
          {line.issues.map((issue, index) => (
            <li
              key={`${issue.code}-${index}`}
              className={
                issue.severity === 'error' ? 'text-danger-fg' : 'text-warning-fg'
              }
            >
              {issue.severity === 'error' ? '✕' : '⚠'} {issue.message}
            </li>
          ))}
          {line.blockers.map((blocker, index) => (
            <li key={`blocker-${index}`} className="text-muted">
              • {blocker}
            </li>
          ))}
        </ul>
      )}

      {line.priceAlert && (
        <div className="mt-3 rounded-[var(--input-radius)] border border-warning-border bg-warning-bg px-3 py-2.5 text-xs text-warning-fg">
          <p>
            <strong>Diferencia de precio ({line.priceAlert.diffPercent}):</strong>{' '}
            {line.priceAlert.message}
          </p>
          <label className="mt-2 flex cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={line.priceAlert.acknowledged}
              disabled={busy || !editable}
              onChange={(event) => {
                const checked = event.target.checked;
                void run(
                  () => acknowledgeImportAlertAction(batchId, line.id, checked),
                  checked ? 'Diferencia de precio aceptada.' : 'Aceptación retirada.',
                );
              }}
              className="h-4 w-4 accent-primary"
            />
            Acepto esta diferencia de precio
          </label>
        </div>
      )}

      {editable ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-muted">Destino de la línea</label>
              <div className="mt-1">
                <CustomSelect
                  value={destination}
                  onChange={changeDestination}
                  options={[...DESTINATION_OPTIONS]}
                  disabled={busy}
                  ariaLabel="Destino de la línea"
                />
              </div>
            </div>

            {destination === 'operating_expense' && (
              <div>
                <label className="block text-xs font-semibold text-muted">Categoría de gasto</label>
                <div className="mt-1">
                  <CustomSelect
                    value={expenseCategory}
                    onChange={setExpenseCategory}
                    options={[
                      { value: '', label: 'Selecciona una categoría...' },
                      ...EXPENSE_CATEGORY_OPTIONS,
                    ]}
                    disabled={busy}
                    ariaLabel="Categoría de gasto"
                  />
                </div>
              </div>
            )}
          </div>

          {destination === 'operating_expense' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-muted">Método de pago</label>
                <div className="mt-1">
                  <CustomSelect
                    value={paymentMethod}
                    onChange={setPaymentMethod}
                    options={[...PAYMENT_OPTIONS]}
                    disabled={busy}
                    ariaLabel="Método de pago"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={applyExpense}
                  disabled={busy}
                  className="btn-island btn-island-primary w-full disabled:opacity-60"
                >
                  {busy ? 'Guardando...' : 'Aplicar como gasto'}
                </button>
              </div>
            </div>
          )}

          {destination === 'personal' && (
            <p className="rounded-[var(--input-radius)] border border-border bg-surface px-3 py-2 text-xs text-muted">
              Esta línea no afecta el inventario ni genera compra. Se registrará solo en el resumen
              del lote como uso personal.
            </p>
          )}

          {destination === 'inventory' && (
            <div className="space-y-3 rounded-[var(--input-radius)] border border-border bg-surface p-3">
              {line.productId && line.matchedProductLabel && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <p className="text-ink">
                    <span className="font-semibold text-success-fg">✓ Asignado:</span>{' '}
                    {line.matchedProductLabel}
                  </p>
                  {!changingProduct && (
                    <button
                      type="button"
                      onClick={() => setChangingProduct(true)}
                      disabled={busy}
                      className="btn-island btn-island-soft px-2.5 py-1 text-[11px]"
                    >
                      Cambiar
                    </button>
                  )}
                </div>
              )}

              {line.matchStatus === 'needs_review' && line.suggestions.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted">Sugerencias del catálogo</p>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {line.suggestions.map((suggestion) => (
                      <button
                        key={suggestion.productId}
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setSelectedProductId(suggestion.productId);
                          const ok = await run(
                            () =>
                              assignImportProductAction(batchId, line.id, suggestion.productId),
                            'Producto asignado y guardado.',
                          );
                          if (ok) setChangingProduct(false);
                        }}
                        className="btn-island btn-island-soft px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        {suggestion.name} · {suggestion.scorePercent}%
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(!line.productId || changingProduct) && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[220px] flex-1">
                    <label className="block text-xs font-semibold text-muted">
                      Asignar producto existente
                    </label>
                    <div className="mt-1">
                      <CustomSelect
                        value={selectedProductId}
                        onChange={setSelectedProductId}
                        options={productOptions}
                        placeholder="Elegir producto del catálogo..."
                        disabled={busy}
                        ariaLabel="Asignar producto existente"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={assignProduct}
                    disabled={busy || !selectedProductId}
                    className="btn-island btn-island-soft px-3.5 py-2 text-xs disabled:opacity-60"
                  >
                    Asignar
                  </button>
                </div>
              )}

              {line.draft ? (
                <DraftEditor
                  key={`${line.id}-${line.draft.sku}-${line.draft.collectionCode}-${line.draft.presentation}`}
                  batchId={batchId}
                  lineId={line.id}
                  draft={line.draft}
                  collections={collections}
                  productTypes={productTypes}
                  brands={brands}
                  onSaved={(msg) => setFeedback(msg)}
                />
              ) : (
                <button
                  type="button"
                  onClick={createDraft}
                  disabled={busy}
                  className="btn-island btn-island-soft px-3.5 py-2 text-xs disabled:opacity-60"
                >
                  + Crear producto nuevo
                </button>
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs font-medium text-danger-fg">
              {error}
            </p>
          )}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted">
          {line.destination === 'operating_expense'
            ? `Gasto operativo · ${line.expenseCategory ?? 'sin categoría'}`
            : line.destination === 'personal'
              ? 'Uso personal / no negocio'
              : line.productId
                ? `Inventario · ${line.matchedProductLabel ?? 'producto asignado'}`
                : 'Inventario · producto pendiente'}
        </p>
      )}
    </article>
  );
}

interface DraftEditorProps {
  readonly batchId: string;
  readonly lineId: string;
  readonly draft: ImportDraftDto;
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
  readonly onSaved: (message: string) => void;
}

function DraftEditor({
  batchId,
  lineId,
  draft,
  collections,
  productTypes,
  brands,
  onSaved,
}: DraftEditorProps) {
  const router = useRouter();
  const isComplete = Boolean(draft.collectionCode && draft.name.trim().length >= 2);
  const [collapsed, setCollapsed] = useState<boolean>(isComplete);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sku, setSku] = useState(draft.sku);
  const [name, setName] = useState(draft.name);
  const [brand, setBrand] = useState(draft.brand);
  const [presentation, setPresentation] = useState(draft.presentation);
  const [collectionCode, setCollectionCode] = useState(draft.collectionCode);
  const [productTypeCode, setProductTypeCode] = useState(draft.productTypeCode);
  const [priceGrossMajor, setPriceGrossMajor] = useState(draft.priceGrossMajor);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const result = await saveImportDraftAction(batchId, lineId, {
        sku: sku.trim(),
        name: name.trim(),
        brand: brand.trim() || null,
        presentation: presentation.trim() || null,
        collectionCode: collectionCode || null,
        productTypeCode: productTypeCode || null,
        priceGrossMajor: priceGrossMajor.trim() || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCollapsed(true);
      onSaved('Producto nuevo guardado en la factura.');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const collectionLabel =
    collections.find((c) => c.code === draft.collectionCode)?.label ?? draft.collectionCode;

  if (collapsed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--input-radius)] border border-border bg-admin-bg px-3 py-2.5 text-xs">
        <div className="min-w-0">
          <p className="font-semibold text-ink">
            <span className="text-success-fg">✓ Producto nuevo:</span> {draft.name}{' '}
            <span className="tabular-nums font-normal text-muted">({draft.sku})</span>
          </p>
          <p className="mt-0.5 text-muted">
            {collectionLabel || 'Sin línea'}
            {draft.presentation ? ` · ${draft.presentation}` : ''}
            {draft.priceGrossMajor ? ` · Venta ₡${draft.priceGrossMajor}` : ' · Pendiente de precio'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="btn-island btn-island-soft px-3 py-1 text-xs"
        >
          Editar
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          Nuevo producto terminado
        </p>
        {isComplete && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            disabled={busy}
            className="text-xs font-medium text-muted hover:text-ink"
          >
            Plegar
          </button>
        )}
      </div>

      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs text-muted">Nombre</label>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            disabled={busy}
            className="input-precise mt-1"
          />
        </div>
        <div>
          <label className="block text-xs text-muted">SKU (opcional)</label>
          <input
            type="text"
            value={sku}
            onChange={(event) => setSku(event.target.value)}
            placeholder="Automático con nombre y código de barras"
            disabled={busy}
            className="input-precise tabular-nums mt-1 uppercase"
          />
        </div>
        <div>
          <label className="block text-xs text-muted">Línea / colección</label>
          <div className="mt-1">
            <CustomSelect
              value={collectionCode}
              onChange={setCollectionCode}
              options={[
                { value: '', label: 'Selecciona una línea...' },
                ...collections.map((collection) => ({
                  value: collection.code,
                  label: collection.label,
                })),
              ]}
              disabled={busy}
              ariaLabel="Línea del producto nuevo"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs text-muted">Categoría / tipo</label>
          <div className="mt-1">
            <CustomSelect
              value={productTypeCode}
              onChange={setProductTypeCode}
              options={[
                { value: '', label: 'Sin tipo asignado' },
                ...productTypes.map((type) => ({ value: type.code, label: type.label })),
              ]}
              disabled={busy}
              ariaLabel="Categoría del producto nuevo"
            />
          </div>
        </div>
        <BrandField
          id={`draft-brand-${lineId}`}
          value={brand}
          onChange={setBrand}
          brands={brands}
          disabled={busy}
        />
        <div>
          <label className="block text-xs text-muted">Precio de venta con IVA 13% (CRC)</label>
          <input
            type="text"
            inputMode="decimal"
            value={priceGrossMajor}
            onChange={(event) => setPriceGrossMajor(event.target.value)}
            placeholder="Opcional; sin precio queda en borrador"
            disabled={busy}
            className="input-precise tabular-nums mt-1"
          />
        </div>
        <div className="sm:col-span-2">
          <PresentationField
            idPrefix={`draft-pres-${lineId}`}
            initialValue={draft.presentation}
            onChange={setPresentation}
            disabled={busy}
          />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="btn-island btn-island-primary px-4 py-2 text-xs disabled:opacity-60"
          >
            {busy ? 'Guardando...' : 'Guardar producto nuevo'}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-danger-fg">
          {error}
        </p>
      )}
    </div>
  );
}
