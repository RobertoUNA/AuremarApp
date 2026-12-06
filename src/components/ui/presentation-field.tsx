'use client';

import { useEffect, useRef, useState } from 'react';
import { CustomSelect } from '@/components/ui/custom-select';
import {
  formatPresentation,
  parsePresentation,
  type PresentationUnitMode,
} from '@/modules/catalog/presentation';

/** 1 onza líquida (US fl oz) = 29.5735295625 ml. */
const ML_PER_OZ = 29.5735295625;

const UNIT_OPTIONS = [
  { value: 'ml', label: 'Mililitros (ml)' },
  { value: 'oz', label: 'Onzas (oz)' },
  { value: 'other', label: 'Otra unidad (g, unidad, set...)' },
] as const;

function formatNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

function parseNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export interface PresentationFieldProps {
  readonly idPrefix: string;
  readonly initialValue?: string | null;
  readonly onChange: (value: string) => void;
  readonly disabled?: boolean;
}

/**
 * Presentación opcional: se ingresa en ml u oz y el sistema convierte a la otra
 * unidad automáticamente (se guarda como "236 ml / 7.98 oz").
 */
export function PresentationField({
  idPrefix,
  initialValue,
  onChange,
  disabled = false,
}: PresentationFieldProps) {
  const parsed = parsePresentation(initialValue);
  const initialMode: PresentationUnitMode =
    parsed.mode === 'both' ? (parsed.mlValue ? 'ml' : 'oz') : parsed.mode;

  const [mode, setMode] = useState<PresentationUnitMode>(initialMode);
  const [mlValue, setMlValue] = useState(parsed.mlValue);
  const [ozValue, setOzValue] = useState(parsed.ozValue);
  const [otherValue, setOtherValue] = useState(parsed.otherValue);

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const conversion = (() => {
    if (mode === 'ml') {
      const ml = parseNumber(mlValue);
      return ml === null ? null : `≈ ${formatNumber(ml / ML_PER_OZ)} oz`;
    }
    if (mode === 'oz') {
      const oz = parseNumber(ozValue);
      return oz === null ? null : `≈ ${formatNumber(oz * ML_PER_OZ)} ml`;
    }
    return null;
  })();

  const computed = (() => {
    if (mode === 'ml') {
      const ml = parseNumber(mlValue);
      if (ml === null) return null;
      return formatPresentation({
        mode: 'both',
        mlValue,
        ozValue: formatNumber(ml / ML_PER_OZ),
      });
    }
    if (mode === 'oz') {
      const oz = parseNumber(ozValue);
      if (oz === null) return null;
      return formatPresentation({
        mode: 'both',
        mlValue: formatNumber(oz * ML_PER_OZ),
        ozValue,
      });
    }
    return formatPresentation({ mode: 'other', otherValue });
  })();

  useEffect(() => {
    onChangeRef.current(computed ?? '');
  }, [computed]);

  return (
    <div className="rounded-[var(--input-radius)] border border-border bg-admin-bg p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-mode`} className="block text-xs font-semibold text-muted">
          Presentación (opcional)
        </label>
        {computed && (
          <span className="tabular-nums text-xs font-semibold text-ink">{computed}</span>
        )}
      </div>

      <div className="mt-1">
        <CustomSelect
          id={`${idPrefix}-mode`}
          value={mode}
          onChange={(value) => setMode(value as PresentationUnitMode)}
          options={[...UNIT_OPTIONS]}
          disabled={disabled}
          ariaLabel="Unidad de presentación"
        />
      </div>

      {mode === 'ml' && (
        <div className="mt-2">
          <label htmlFor={`${idPrefix}-ml`} className="block text-xs text-muted">
            Contenido en ml
          </label>
          <input
            id={`${idPrefix}-ml`}
            type="text"
            inputMode="decimal"
            value={mlValue}
            onChange={(event) => setMlValue(event.target.value)}
            placeholder="Ej. 236"
            disabled={disabled}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      )}

      {mode === 'oz' && (
        <div className="mt-2">
          <label htmlFor={`${idPrefix}-oz`} className="block text-xs text-muted">
            Contenido en oz
          </label>
          <input
            id={`${idPrefix}-oz`}
            type="text"
            inputMode="decimal"
            value={ozValue}
            onChange={(event) => setOzValue(event.target.value)}
            placeholder="Ej. 8"
            disabled={disabled}
            className="input-precise tabular-nums mt-1"
          />
        </div>
      )}

      {mode === 'other' && (
        <div className="mt-2">
          <label htmlFor={`${idPrefix}-other`} className="block text-xs text-muted">
            Presentación personalizada
          </label>
          <input
            id={`${idPrefix}-other`}
            type="text"
            value={otherValue}
            onChange={(event) => setOtherValue(event.target.value)}
            placeholder="Ej. 220 g · Unidad · Set x3"
            disabled={disabled}
            className="input-precise mt-1"
          />
        </div>
      )}

      {conversion && (
        <p className="mt-1.5 text-[11px] text-muted">
          Conversión automática: <span className="tabular-nums font-medium text-ink">{conversion}</span>
        </p>
      )}
    </div>
  );
}
