import { minorToMajorString } from './arithmetic';
import { MINOR_SCALE, type CurrencyCode, type MinorUnits } from './types';

export interface FormatMoneyOptions {
  readonly locale?: string;
  readonly showDecimals?: boolean;
}

const MAX_SAFE_WHOLE_FOR_INTL = BigInt(Number.MAX_SAFE_INTEGER) / MINOR_SCALE;

/**
 * Formats minor integer units deterministically in CRC (₡) or USD ($).
 */
export function formatMoney(
  amountMinor: MinorUnits,
  currency: CurrencyCode,
  options: FormatMoneyOptions = {},
): string {
  const showDecimals = options.showDecimals ?? true;
  const locale = options.locale ?? (currency === 'CRC' ? 'es-CR' : 'en-US');

  const absMinor = amountMinor < 0n ? -amountMinor : amountMinor;
  const absWhole = absMinor / MINOR_SCALE;

  if (absWhole <= MAX_SAFE_WHOLE_FOR_INTL) {
    const majorNumeric = Number(minorToMajorString(amountMinor));
    const formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: showDecimals ? 2 : 0,
      maximumFractionDigits: showDecimals ? 2 : 0,
    }).format(majorNumeric);

    return formatted;
  }

  const symbol = currency === 'CRC' ? '₡' : '$';
  const sign = amountMinor < 0n ? '-' : '';
  return `${sign}${symbol}${minorToMajorString(absMinor)}`;
}
