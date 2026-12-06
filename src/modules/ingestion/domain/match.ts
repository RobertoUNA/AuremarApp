import { normalizeText } from './normalize';

export interface CatalogCandidate {
  readonly id: string;
  readonly sku: string;
  readonly name: string;
  readonly barcode: string | null;
}

export interface MatchInput {
  readonly barcode: string | null;
  readonly sku: string | null;
  readonly name: string;
}

export type MatchMethod = 'barcode' | 'sku' | 'name_exact' | 'name_fuzzy' | 'manual';

export interface MatchSuggestion {
  readonly productId: string;
  readonly sku: string;
  readonly name: string;
  readonly score: number;
}

export interface MatchResult {
  readonly status: 'matched' | 'new' | 'needs_review';
  readonly method: MatchMethod | null;
  /** Producto asignado (o preseleccionado cuando requiere revisión). */
  readonly productId: string | null;
  readonly suggestions: readonly MatchSuggestion[];
  readonly reason?: string;
}

export const FUZZY_AUTO_SUGGEST = 0.85;
export const FUZZY_MIN_CANDIDATE = 0.6;
const BARCODE_NAME_MISMATCH = 0.3;

function bigrams(text: string): Map<string, number> {
  const padded = ` ${text} `;
  const result = new Map<string, number>();
  for (let i = 0; i < padded.length - 1; i += 1) {
    const gram = padded.slice(i, i + 2);
    result.set(gram, (result.get(gram) ?? 0) + 1);
  }
  return result;
}

/** Coeficiente de Dice sobre bigramas de nombres normalizados (0–1). */
export function nameSimilarity(a: string, b: string): number {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (left === '' || right === '') return 0;
  if (left === right) return 1;
  const leftGrams = bigrams(left);
  const rightGrams = bigrams(right);
  let overlap = 0;
  let total = 0;
  for (const count of leftGrams.values()) total += count;
  for (const count of rightGrams.values()) total += count;
  for (const [gram, count] of leftGrams) {
    overlap += Math.min(count, rightGrams.get(gram) ?? 0);
  }
  return (2 * overlap) / total;
}

function toSuggestion(product: CatalogCandidate, score: number): MatchSuggestion {
  return { productId: product.id, sku: product.sku, name: product.name, score };
}

/**
 * Orden: barcode → SKU → nombre exacto → nombre difuso. Se detiene en el primer acierto.
 * Nunca asigna automáticamente por similitud difusa: solo sugiere.
 */
export function matchProduct(input: MatchInput, catalog: readonly CatalogCandidate[]): MatchResult {
  if (input.barcode) {
    const byBarcode = catalog.find((product) => product.barcode === input.barcode);
    if (byBarcode) {
      const score = nameSimilarity(input.name, byBarcode.name);
      if (score < BARCODE_NAME_MISMATCH) {
        return {
          status: 'needs_review',
          method: 'barcode',
          productId: byBarcode.id,
          suggestions: [toSuggestion(byBarcode, score)],
          reason: 'El código de barras coincide pero el nombre es muy distinto. ¿Es el mismo producto?',
        };
      }
      return {
        status: 'matched',
        method: 'barcode',
        productId: byBarcode.id,
        suggestions: [toSuggestion(byBarcode, 1)],
      };
    }
  }

  if (input.sku) {
    const sku = input.sku.trim().toUpperCase();
    const bySku = catalog.find((product) => product.sku.toUpperCase() === sku);
    if (bySku) {
      return {
        status: 'matched',
        method: 'sku',
        productId: bySku.id,
        suggestions: [toSuggestion(bySku, 1)],
      };
    }
  }

  const normalizedName = normalizeText(input.name);
  const exact = catalog.filter((product) => normalizeText(product.name) === normalizedName);
  if (exact.length === 1) {
    const [only] = exact;
    return {
      status: 'matched',
      method: 'name_exact',
      productId: only!.id,
      suggestions: [toSuggestion(only!, 1)],
    };
  }
  if (exact.length > 1) {
    return {
      status: 'needs_review',
      method: 'name_exact',
      productId: null,
      suggestions: exact.slice(0, 3).map((product) => toSuggestion(product, 1)),
      reason: 'Hay varios productos con el mismo nombre.',
    };
  }

  const ranked = catalog
    .map((product) => ({ product, score: nameSimilarity(input.name, product.name) }))
    .filter((entry) => entry.score >= FUZZY_MIN_CANDIDATE)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (ranked.length === 0) {
    return { status: 'new', method: null, productId: null, suggestions: [] };
  }

  const [best, second] = ranked;
  const clearWinner = best!.score >= FUZZY_AUTO_SUGGEST && (!second || best!.score - second.score >= 0.05);
  return {
    status: 'needs_review',
    method: 'name_fuzzy',
    productId: clearWinner ? best!.product.id : null,
    suggestions: ranked.map((entry) => toSuggestion(entry.product, entry.score)),
    reason: clearWinner
      ? 'Coincidencia probable por nombre; confírmala.'
      : 'Varios productos se parecen; elige uno o crea uno nuevo.',
  };
}
