'use client';

import { useEffect, useMemo, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import { createBrandAction } from './catalog-actions';
import type { CatalogTaxonomyDto } from './catalog-dto';

export interface BrandFieldProps {
  readonly id: string;
  readonly name?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly brands: readonly CatalogTaxonomyDto[];
  readonly disabled?: boolean;
  readonly label?: string;
}

/**
 * Droplist de marcas conectado al catálogo maestro (`catalog_taxonomies` · `brand`).
 * Permite agregar una marca nueva inline sin salir del formulario actual.
 */
export function BrandField({
  id,
  name,
  value,
  onChange,
  brands,
  disabled = false,
  label = 'Marca (opcional)',
}: BrandFieldProps) {
  const [localBrands, setLocalBrands] = useState<readonly CatalogTaxonomyDto[]>(brands);
  const [adding, setAdding] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalBrands((prev) => {
      const merged = new Map<string, CatalogTaxonomyDto>();
      for (const item of brands) merged.set(item.code, item);
      for (const item of prev) {
        if (!merged.has(item.code)) merged.set(item.code, item);
      }
      return [...merged.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    });
  }, [brands]);

  const options = useMemo(() => {
    const list = [
      { value: '', label: 'Sin marca asignada' },
      ...localBrands.map((brand) => ({ value: brand.label, label: brand.label })),
    ];
    const trimmed = value.trim();
    if (
      trimmed !== '' &&
      !localBrands.some((b) => b.label.toLowerCase() === trimmed.toLowerCase())
    ) {
      list.push({ value: trimmed, label: `${trimmed} (actual)` });
    }
    return list;
  }, [localBrands, value]);

  async function handleCreateBrand() {
    const trimmed = newBrandName.trim();
    if (trimmed.length < 2) {
      setError('Escribe al menos 2 caracteres para la nueva marca.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await createBrandAction(trimmed);
      if (!result.ok || !result.brand) {
        setError(result.error ?? 'No fue posible crear la marca.');
        return;
      }
      const created = result.brand;
      setLocalBrands((prev) => {
        if (prev.some((item) => item.code === created.code)) return prev;
        return [...prev, created].sort((a, b) => a.label.localeCompare(b.label, 'es'));
      });
      onChange(created.label);
      setNewBrandName('');
      setAdding(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-semibold text-muted">
          {label}
        </label>
        {!adding && !disabled && (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setError(null);
            }}
            className="text-[11px] font-semibold text-primary hover:underline"
          >
            + Nueva marca
          </button>
        )}
      </div>

      <div className="mt-1">
        <CustomSelect
          id={id}
          value={value}
          onChange={onChange}
          options={options}
          disabled={disabled || saving}
          ariaLabel={label}
        />
      </div>

      {adding && (
        <div className="mt-2 rounded-[var(--input-radius)] border border-border bg-admin-bg p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newBrandName}
              onChange={(event) => setNewBrandName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleCreateBrand();
                } else if (event.key === 'Escape') {
                  setAdding(false);
                  setError(null);
                }
              }}
              placeholder="Ej. Bath & Body Works, Sol de Janeiro..."
              disabled={saving}
              aria-label="Nombre de la nueva marca"
              className="input-precise flex-1 min-w-[160px]"
            />
            <button
              type="button"
              onClick={() => void handleCreateBrand()}
              disabled={saving}
              className="btn-island btn-island-primary px-3 py-1.5 text-xs disabled:opacity-60"
            >
              {saving ? 'Agregando...' : 'Agregar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setNewBrandName('');
                setError(null);
              }}
              disabled={saving}
              className="btn-island btn-island-soft px-2.5 py-1.5 text-xs disabled:opacity-60"
            >
              Cancelar
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[11px] font-medium text-danger-fg">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
