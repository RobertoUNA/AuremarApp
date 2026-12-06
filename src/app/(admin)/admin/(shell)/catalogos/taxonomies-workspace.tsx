'use client';

import { useActionState, useRef } from 'react';
import type { TaxonomyGroupKey } from '@/modules/catalog/types';
import {
  createTaxonomyAction,
  toggleTaxonomyAction,
  type FormActionResult,
} from '../../catalog-actions';
import type { CatalogTaxonomyDto } from '../../catalog-dto';

interface TaxonomiesWorkspaceProps {
  readonly collections: readonly CatalogTaxonomyDto[];
  readonly productTypes: readonly CatalogTaxonomyDto[];
  readonly brands: readonly CatalogTaxonomyDto[];
}

const initialState: FormActionResult = { ok: false, error: null };

function TaxonomyColumn({
  groupKey,
  title,
  subtitle,
  codePlaceholder,
  labelPlaceholder,
  items,
}: {
  readonly groupKey: TaxonomyGroupKey;
  readonly title: string;
  readonly subtitle: string;
  readonly codePlaceholder: string;
  readonly labelPlaceholder: string;
  readonly items: readonly CatalogTaxonomyDto[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(
    async (prev: FormActionResult, formData: FormData) => {
      const res = await createTaxonomyAction(prev, formData);
      if (res.ok) {
        formRef.current?.reset();
      }
      return res;
    },
    initialState,
  );

  return (
    <section className="rounded-[var(--card-radius)] border border-border bg-surface p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-xs text-muted">{subtitle}</p>
      </div>

      <form
        ref={formRef}
        action={formAction}
        className="rounded-[var(--card-radius)] border border-border bg-admin-bg p-4 space-y-3"
      >
        <input type="hidden" name="groupKey" value={groupKey} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`tax-code-${groupKey}`} className="block text-xs font-semibold text-muted">
              Código
            </label>
            <input
              id={`tax-code-${groupKey}`}
              name="code"
              type="text"
              required
              placeholder={codePlaceholder}
              className="input-precise tabular-nums mt-1 uppercase"
            />
          </div>

          <div>
            <label htmlFor={`tax-label-${groupKey}`} className="block text-xs font-semibold text-muted">
              Nombre visible
            </label>
            <input
              id={`tax-label-${groupKey}`}
              name="label"
              type="text"
              required
              placeholder={labelPlaceholder}
              className="input-precise mt-1"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`tax-desc-${groupKey}`} className="block text-xs font-semibold text-muted">
            Descripción breve (opcional)
          </label>
          <input
            id={`tax-desc-${groupKey}`}
            name="description"
            type="text"
            placeholder="Detalle para uso operativo..."
            className="input-precise mt-1"
          />
        </div>

        {state.error && (
          <p
            role="alert"
            className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-fg"
          >
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="btn-island btn-island-primary text-xs disabled:opacity-60"
        >
          {isPending ? 'Guardando...' : '+ Agregar al catálogo'}
        </button>
      </form>

      <div className="divide-y divide-border">
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-ink">{item.label}</span>
                <span className="tabular-nums text-xs text-muted">({item.code})</span>
                <span
                  className={`badge-semantic ${
                    item.active ? 'badge-success' : 'badge-neutral'
                  }`}
                >
                  {item.active ? 'Activo' : 'Inactivo'}
                </span>
              </div>
              {item.description && (
                <p className="mt-0.5 text-xs text-muted">{item.description}</p>
              )}
            </div>

            <form action={toggleTaxonomyAction}>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="nextActive" value={item.active ? 'false' : 'true'} />
              <button
                type="submit"
                className="btn-island btn-island-soft px-3 py-1.5 text-xs"
              >
                {item.active ? 'Desactivar' : 'Activar'}
              </button>
            </form>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TaxonomiesWorkspace({
  collections,
  productTypes,
  brands,
}: TaxonomiesWorkspaceProps) {
  return (
    <div className="space-y-6">
      <header className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-semibold text-ink">
          Catálogos y Clasificación
        </h1>
        <p className="mt-1 text-sm text-muted">
          Administra líneas de colección, categorías o tipos de producto y marcas para organizar tu catálogo sin tocar código.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <TaxonomyColumn
          groupKey="collection"
          title="Líneas / Colecciones"
          subtitle="Agrupaciones de marca (ej. BODY, HOME, MEN, ACCESORIOS, CAPILAR)."
          codePlaceholder="CAPILAR"
          labelPlaceholder="AUREMAR · CAPILAR"
          items={collections}
        />

        <TaxonomyColumn
          groupKey="product_type"
          title="Categorías / Tipos de Producto"
          subtitle="Formato o familia de producto terminado (ej. Colonia, Crema, Vela, Sérum)."
          codePlaceholder="SERUM"
          labelPlaceholder="Sérum Facial / Corporal"
          items={productTypes}
        />

        <TaxonomyColumn
          groupKey="brand"
          title="Marcas"
          subtitle="Marcas comerciales disponibles al crear productos o cargar facturas (ej. Vaseline, EOS, Fruit Fusion)."
          codePlaceholder="FRUIT_FUSION"
          labelPlaceholder="Fruit Fusion"
          items={brands}
        />
      </div>
    </div>
  );
}
