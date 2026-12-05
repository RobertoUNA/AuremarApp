export type PresentationUnitMode = 'ml' | 'oz' | 'both' | 'other';

export interface ParsedPresentation {
  readonly mode: PresentationUnitMode;
  readonly mlValue: string;
  readonly ozValue: string;
  readonly otherValue: string;
}

function cleanMeasureValue(value?: string | null): string {
  return (value ?? '').trim().replace(',', '.');
}

/**
 * Formats product presentation in ml, oz, both ("236 ml / 8 oz"), or custom unit ("220 g").
 */
export function formatPresentation(input: {
  readonly mode: PresentationUnitMode;
  readonly mlValue?: string | null;
  readonly ozValue?: string | null;
  readonly otherValue?: string | null;
}): string | null {
  const ml = cleanMeasureValue(input.mlValue);
  const oz = cleanMeasureValue(input.ozValue);
  const other = (input.otherValue ?? '').trim();

  switch (input.mode) {
    case 'ml':
      return ml ? `${ml} ml` : null;
    case 'oz':
      return oz ? `${oz} oz` : null;
    case 'both': {
      if (ml && oz) return `${ml} ml / ${oz} oz`;
      if (ml) return `${ml} ml`;
      if (oz) return `${oz} oz`;
      return null;
    }
    case 'other':
      return other || null;
  }
}

const BOTH_PATTERN = /^(\d+(?:\.\d+)?)\s*ml\s*(?:\/|\||·|-)\s*(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?oz$/i;
const ML_ONLY_PATTERN = /^(\d+(?:\.\d+)?)\s*ml$/i;
const OZ_ONLY_PATTERN = /^(\d+(?:\.\d+)?)\s*(?:fl\.?\s*)?oz$/i;

/**
 * Parses a stored presentation string back into structured ml / oz / both / other form fields.
 */
export function parsePresentation(raw?: string | null): ParsedPresentation {
  const value = (raw ?? '').trim();
  if (!value) {
    return { mode: 'ml', mlValue: '', ozValue: '', otherValue: '' };
  }

  const bothMatch = BOTH_PATTERN.exec(value);
  if (bothMatch) {
    return {
      mode: 'both',
      mlValue: bothMatch[1] ?? '',
      ozValue: bothMatch[2] ?? '',
      otherValue: '',
    };
  }

  const mlMatch = ML_ONLY_PATTERN.exec(value);
  if (mlMatch) {
    return {
      mode: 'ml',
      mlValue: mlMatch[1] ?? '',
      ozValue: '',
      otherValue: '',
    };
  }

  const ozMatch = OZ_ONLY_PATTERN.exec(value);
  if (ozMatch) {
    return {
      mode: 'oz',
      mlValue: '',
      ozValue: ozMatch[1] ?? '',
      otherValue: '',
    };
  }

  return {
    mode: 'other',
    mlValue: '',
    ozValue: '',
    otherValue: value,
  };
}
