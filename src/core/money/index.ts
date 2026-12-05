import { convertMoney, normalizeExchangeRate } from './arithmetic';
import type { CurrencyCode, FrozenMonetarySnapshot, MajorAmountInput, MinorUnits } from './types';

export * from './types';
export * from './arithmetic';
export * from './vat';
export * from './format';

/**
 * Freezes a monetary transaction snapshot with the exact exchange rate in effect
 * at transaction time and computes its consolidated CRC equivalent.
 */
export function freezeTransactionAmount(params: {
  currency: CurrencyCode;
  amountOriginalMinor: MinorUnits;
  exchangeRateUsed: MajorAmountInput;
}): FrozenMonetarySnapshot {
  const { formatted: normalizedRate } = normalizeExchangeRate(params.exchangeRateUsed);
  const amountCrcMinor = convertMoney(
    params.amountOriginalMinor,
    params.currency,
    'CRC',
    normalizedRate,
  );

  return {
    currency: params.currency,
    amountOriginalMinor: params.amountOriginalMinor,
    exchangeRateUsed: normalizedRate,
    amountCrcMinor,
  };
}
