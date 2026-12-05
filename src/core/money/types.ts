export type CurrencyCode = 'CRC' | 'USD';

/**
 * Minor units in integer form (céntimos for CRC, cents for USD).
 * 1 CRC = 100 céntimos; 1 USD = 100 cents.
 */
export type MinorUnits = bigint;

export type MajorAmountInput = string | number;

export interface FrozenMonetarySnapshot {
  readonly currency: CurrencyCode;
  readonly amountOriginalMinor: MinorUnits;
  readonly exchangeRateUsed: string;
  readonly amountCrcMinor: MinorUnits;
}

export interface VatBreakdown {
  readonly currency: CurrencyCode;
  readonly rateBps: number;
  readonly netMinor: MinorUnits;
  readonly vatMinor: MinorUnits;
  readonly grossMinor: MinorUnits;
}

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = ['CRC', 'USD'] as const;

export const MINOR_SCALE = 100n;
export const MINOR_DECIMALS = 2;

export const STANDARD_CR_VAT_BPS = 1300; // 13.00% IVA Costa Rica
export const REDUCED_CR_VAT_7_BPS = 700; // 7.00% informativo compras
export const EXEMPT_VAT_BPS = 0; // 0.00% exento
export const BPS_DENOMINATOR = 10_000n;
