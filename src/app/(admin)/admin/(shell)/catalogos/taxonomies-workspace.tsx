'use client';

import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { Drawer } from '@/components/ui/drawer';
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

interface CatalogTabMeta {
  readonly groupKey: TaxonomyGroupKey;
  readonly tabLabel: string;
  readonly singularLabel: string;
  readonly subtitle: string;
  readonly codePlaceholder: string;
  readonly labelPlaceholder: string;
}

const TABS: readonly CatalogTabMeta[] = [
  {
    groupKey: 'collection',
    tabLabel: 'Líneas / Colecciones',
    singularLabel: 'línea',
    subtitle: 'Agrupaciones de catálogo (ej. BODY, HOME, MEN, ACCESORIOS, CAPILAR).',
    codePlaceholder: 'CAPILAR',
    labelPlaceholder: 'Línea Capilar',
  },
  {
    groupKey: 'product_type',
    tabLabel: 'Categorías / Tipos',
    singularLabel: 'categoría',
    subtitle: 'Formato o familia de producto terminado (ej. Colonia, Crema, Vela, Sérum).',
    codePlaceholder: 'SERUM',
    labelPlaceholder: 'Sérum Facial / Corporal',
  },
  {
    groupKey: 'brand',
    tabLabel: 'Marcas',
    singularLabel: 'marca',
    subtitle: 'Marcas comerciales disponibles al crear productos o importar facturas.',
    codePlaceholder: 'FRUIT_FUSION',
    labelPlaceholder: 'Fruit Fusion',
  },
];

const initialState: FormActionResult = { ok: false, error: null };

function CreateTaxonomyModal({
  open,
  onClose,
  meta,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly meta: CatalogTabMeta;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState(createTaxonomyAction, initialState);

  useEffect(() => {
    if (state.ok && state.completedAt) {
      formRef.current?.reset();
      onClose();
    }
  }, [state.ok, state.completedAt, onClose]);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title={`Agregar ${meta.singularLabel}`}
      subtitle={meta.subtitle}
    >
      <form ref={formRef} action={formAction} className="space-y-4">
        <input type="hidden" name="groupKey" value={meta.groupKey} />

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`tax-label-${meta.groupKey}`}
              className="block text-xs font-semibold text-muted"
            >
              Nombre visible
            </label>
            <input
              id={`tax-label-${meta.groupKey}`}
              name="label"
              type="text"
              required
              placeholder={meta.labelPlaceholder}
              className="input-precise mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`tax-code-${meta.groupKey}`}
              className="block text-xs font-semibold text-muted"
            >
              Código único
            </label>
            <input
              id={`tax-code-${meta.groupKey}`}
              name="code"
              type="text"
              required
              placeholder={meta.codePlaceholder}
              className="input-precise tabular-nums mt-1 uppercase"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`tax-desc-${meta.groupKey}`}
            className="block text-xs font-semibold text-muted"
          >
            Descripción breve (opcional)
          </label>
          <input
            id={`tax-desc-${meta.groupKey}`}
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

        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <button type="button" onClick={onClose} className="btn-island btn-island-soft">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="btn-island btn-island-primary disabled:opacity-60"
          >
            {isPending ? 'Guardando...' : '+ Agregar al catálogo'}
          </button>
        </div>
      </form>
    </Drawer>
  );
}

export function TaxonomiesWorkspace({
  collections,
  productTypes,
  brands,
}: TaxonomiesWorkspaceProps) {
  const [activeGroup, setActiveGroup] = useState<TaxonomyGroupKey>('collection');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);

  const itemsByGroup: Record<TaxonomyGroupKey, readonly CatalogTaxonomyDto[]> = {
    collection: collections,
    product_type: productTypes,
    brand: brands,
  };

  const activeMeta = TABS.find((tab) => tab.groupKey === activeGroup) ?? TABS[0]!;
  const activeItems = itemsByGroup[activeGroup];

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return activeItems;
    return activeItems.filter((item) =>
      [item.label, item.code, item.description ?? ''].join(' ').toLowerCase().includes(term),
    );
  }, [activeItems, search]);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">
            Catálogos y Clasificación
          </h1>
          <p className="mt-1 text-sm text-muted">
            Administra líneas de colección, categorías o tipos de producto y marcas para organizar
            tu catálogo sin tocar código.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="btn-island btn-island-primary"
        >
          + Nueva {activeMeta.singularLabel}
        </button>
      </header>

      {/* Selector de catálogo por tabs */}
      <div
        role="tablist"
        aria-label="Tipo de catálogo maestro"
        className="flex flex-wrap items-center gap-2"
      >
        {TABS.map((tab) => {
          const selected = tab.groupKey === activeGroup;
          const count = itemsByGroup[tab.groupKey].length;
          return (
            <button
              key={tab.groupKey}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setActiveGroup(tab.groupKey);
                setSearch('');
              }}
              className={`btn-island text-sm transition-colors ${
                selected ? 'btn-island-primary' : 'btn-island-soft'
              }`}
            >
              <span>{tab.tabLabel}</span>
              <span
                className={`tabular-nums rounded-full px-2 py-0.5 text-xs ${
                  selected ? 'bg-surface/20 text-on-primary' : 'bg-admin-bg text-muted'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Descripción y filtro del catálogo activo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{activeMeta.subtitle}</p>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={`Buscar ${activeMeta.singularLabel}...`}
          aria-label={`Buscar ${activeMeta.singularLabel}`}
          className="input-precise max-w-xs"
        />
      </div>

      {/* Tabla editorial limpia */}
      <div className="overflow-x-auto rounded-[var(--card-radius)] border border-border bg-surface">
        {activeItems.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="font-display text-2xl font-semibold text-ink">
              Aún no hay registros en {activeMeta.tabLabel}
            </p>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-island btn-island-primary mt-4"
            >
              + Agregar primera {activeMeta.singularLabel}
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted">
            Ningún registro coincide con tu búsqueda.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                <th className="px-4 py-3 font-semibold">Nombre visible</th>
                <th className="px-4 py-3 font-semibold">Código</th>
                <th className="px-4 py-3 font-semibold">Descripción</th>
                <th className="px-4 py-3 font-semibold">Estado</th>
                <th className="px-4 py-3 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-admin-bg/70 transition-colors">
                  <td className="px-4 py-3.5 font-semibold text-ink">{item.label}</td>
                  <td className="px-4 py-3.5">
                    <span className="font-mono text-xs rounded-[var(--input-radius)] border border-border bg-admin-bg px-2 py-0.5 text-ink">
                      {item.code}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-muted">{item.description || '—'}</td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`badge-semantic ${
                        item.active ? 'badge-botanical' : 'badge-neutral'
                      }`}
                    >
                      {item.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <form action={toggleTaxonomyAction} className="inline">
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="nextActive" value={String(!item.active)} />
                      <button
                        type="submit"
                        className="btn-island btn-island-soft px-3 py-1.5 text-xs"
                      >
                        {item.active ? 'Desactivar' : 'Activar'}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <CreateTaxonomyModal
        key={activeGroup}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        meta={activeMeta}
      />
    </section>
  );
}
