import { divideRoundHalfUp, type MinorUnits } from '@/core/money';

/** Umbral por defecto (5 %) en puntos base. */
export const DEFAULT_PRICE_ALERT_BPS = 500;

export interface PriceAlert {
  readonly kind: 'vs_last_cost' | 'within_batch';
  readonly previousCrcMinor: MinorUnits;
  readonly currentCrcMinor: MinorUnits;
  /** Diferencia relativa en puntos base (+1200 = +12 %). */
  readonly diffBps: number;
  readonly minHistoryCrcMinor: MinorUnits | null;
  readonly maxHistoryCrcMinor: MinorUnits | null;
  readonly message: string;
}

export function relativeDiffBps(previous: MinorUnits, current: MinorUnits): number {
  if (previous <= 0n) return 0;
  return Number(divideRoundHalfUp((current - previous) * 10_000n, previous));
}

function formatPercent(diffBps: number): string {
  const sign = diffBps > 0 ? '+' : '';
  return `${sign}${(diffBps / 100).toFixed(1).replace('.', ',')} %`;
}

function formatColones(minor: MinorUnits): string {
  const whole = minor / 100n;
  const cents = minor % 100n;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return cents === 0n ? `₡${grouped}` : `₡${grouped},${cents.toString().padStart(2, '0')}`;
}

export interface PriceAlertInput {
  readonly currentUnitCostCrcMinor: MinorUnits;
  /** Último costo registrado del producto (0 o null = sin historial). */
  readonly lastUnitCostCrcMinor: MinorUnits | null;
  readonly minHistoryCrcMinor?: MinorUnits | null;
  readonly maxHistoryCrcMinor?: MinorUnits | null;
  readonly thresholdBps?: number;
}

/** Compara contra el último costo. Devuelve null si no hay historial o la diferencia es menor al umbral. */
export function computePriceAlert(input: PriceAlertInput): PriceAlert | null {
  const last = input.lastUnitCostCrcMinor;
  if (last === null || last <= 0n) return null;

  const threshold = input.thresholdBps ?? DEFAULT_PRICE_ALERT_BPS;
  const diffBps = relativeDiffBps(last, input.currentUnitCostCrcMinor);
  if (Math.abs(diffBps) <= threshold) return null;

  return {
    kind: 'vs_last_cost',
    previousCrcMinor: last,
    currentCrcMinor: input.currentUnitCostCrcMinor,
    diffBps,
    minHistoryCrcMinor: input.minHistoryCrcMinor ?? null,
    maxHistoryCrcMinor: input.maxHistoryCrcMinor ?? null,
    message: `Antes ${formatColones(last)}, ahora ${formatColones(input.currentUnitCostCrcMinor)} (${formatPercent(diffBps)})`,
  };
}

export interface BatchPricePoint {
  readonly key: string;
  readonly productId: string;
  readonly unitCostCrcMinor: MinorUnits;
}

/**
 * Detecta el mismo producto con costos distintos dentro del mismo lote.
 * Devuelve las alertas por `key` de cada punto involucrado.
 */
export function detectBatchPriceConflicts(
  points: readonly BatchPricePoint[],
  thresholdBps: number = DEFAULT_PRICE_ALERT_BPS,
): Map<string, PriceAlert> {
  const byProduct = new Map<string, BatchPricePoint[]>();
  for (const point of points) {
    const list = byProduct.get(point.productId) ?? [];
    list.push(point);
    byProduct.set(point.productId, list);
  }

  const alerts = new Map<string, PriceAlert>();
  for (const list of byProduct.values()) {
    if (list.length < 2) continue;
    for (const point of list) {
      const other = list.find(
        (candidate) =>
          candidate.key !== point.key &&
          Math.abs(relativeDiffBps(candidate.unitCostCrcMinor, point.unitCostCrcMinor)) > thresholdBps,
      );
      if (!other) continue;
      const diffBps = relativeDiffBps(other.unitCostCrcMinor, point.unitCostCrcMinor);
      alerts.set(point.key, {
        kind: 'within_batch',
        previousCrcMinor: other.unitCostCrcMinor,
        currentCrcMinor: point.unitCostCrcMinor,
        diffBps,
        minHistoryCrcMinor: null,
        maxHistoryCrcMinor: null,
        message: `Otra factura del lote lo trae a ${formatColones(other.unitCostCrcMinor)}, esta a ${formatColones(point.unitCostCrcMinor)} (${formatPercent(diffBps)})`,
      });
    }
  }
  return alerts;
}
