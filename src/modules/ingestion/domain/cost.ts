import { divideRoundHalfUp, extractVatFromGross, type MinorUnits } from '@/core/money';

export interface LineCostInput {
  /** Costo unitario base de la factura (antes de impuesto si no está incluido). */
  readonly unitBaseMinor: MinorUnits;
  readonly taxBps: number;
  readonly taxIncluded: boolean;
  readonly quantity: number;
}

export interface LineCost {
  readonly unitTotalMinor: MinorUnits;
  /** Impuesto por unidad (informativo cuando ya estaba incluido). */
  readonly unitTaxMinor: MinorUnits;
  readonly lineTotalMinor: MinorUnits;
}

/**
 * Costo final por línea: siempre se guarda el costo completo pagado.
 * - Impuesto no incluido: total = base + round(base × tasa).
 * - Impuesto incluido: total = base (el impuesto se extrae solo como dato).
 * El redondeo es por unidad, igual que `purchase_items.final_unit_cost_*`.
 */
export function computeLineCost(input: LineCostInput): LineCost {
  if (input.quantity <= 0 || !Number.isInteger(input.quantity)) {
    throw new Error('La cantidad debe ser un entero positivo.');
  }
  if (input.unitBaseMinor < 0n) {
    throw new Error('El costo unitario no puede ser negativo.');
  }

  let unitTaxMinor = 0n;
  let unitTotalMinor = input.unitBaseMinor;

  if (input.taxBps > 0) {
    if (input.taxIncluded) {
      unitTaxMinor = extractVatFromGross(input.unitBaseMinor, 'CRC', input.taxBps).vatMinor;
    } else {
      unitTaxMinor = divideRoundHalfUp(input.unitBaseMinor * BigInt(input.taxBps), 10_000n);
      unitTotalMinor = input.unitBaseMinor + unitTaxMinor;
    }
  }

  return {
    unitTotalMinor,
    unitTaxMinor,
    lineTotalMinor: unitTotalMinor * BigInt(input.quantity),
  };
}
