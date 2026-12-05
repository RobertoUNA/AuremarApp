import { divideRoundHalfUp } from './arithmetic';
import {
  BPS_DENOMINATOR,
  STANDARD_CR_VAT_BPS,
  type CurrencyCode,
  type MinorUnits,
  type VatBreakdown,
} from './types';

function assertValidRateBps(rateBps: number): bigint {
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10_000) {
    throw new Error(`Invalid VAT basis points rate: ${rateBps}`);
  }
  return BigInt(rateBps);
}

function assertNonNegativeMinor(amountMinor: MinorUnits): void {
  if (amountMinor < 0n) {
    throw new Error(`Monetary amount cannot be negative for VAT calculation: ${amountMinor.toString()}`);
  }
}

/**
 * Calculates VAT on top of a net (pre-tax) amount.
 * Guarantees invariant: netMinor + vatMinor === grossMinor.
 */
export function calculateVatFromNet(
  netMinor: MinorUnits,
  currency: CurrencyCode,
  rateBps: number = STANDARD_CR_VAT_BPS,
): VatBreakdown {
  assertNonNegativeMinor(netMinor);
  const rate = assertValidRateBps(rateBps);

  const vatMinor = rate === 0n ? 0n : divideRoundHalfUp(netMinor * rate, BPS_DENOMINATOR);
  const grossMinor = netMinor + vatMinor;

  return {
    currency,
    rateBps,
    netMinor,
    vatMinor,
    grossMinor,
  };
}

/**
 * Extracts VAT from a gross (VAT-included) consumer price.
 * Uses net = roundHalfUp(gross * 10000 / (10000 + rateBps)) and vat = gross - net
 * so that netMinor + vatMinor === grossMinor holds strictly without losing 1 minor unit.
 */
export function extractVatFromGross(
  grossMinor: MinorUnits,
  currency: CurrencyCode,
  rateBps: number = STANDARD_CR_VAT_BPS,
): VatBreakdown {
  assertNonNegativeMinor(grossMinor);
  const rate = assertValidRateBps(rateBps);

  if (rate === 0n) {
    return {
      currency,
      rateBps,
      netMinor: grossMinor,
      vatMinor: 0n,
      grossMinor,
    };
  }

  const netMinor = divideRoundHalfUp(grossMinor * BPS_DENOMINATOR, BPS_DENOMINATOR + rate);
  const vatMinor = grossMinor - netMinor;

  return {
    currency,
    rateBps,
    netMinor,
    vatMinor,
    grossMinor,
  };
}
