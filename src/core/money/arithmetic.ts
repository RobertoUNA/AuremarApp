import {
  MINOR_DECIMALS,
  MINOR_SCALE,
  type CurrencyCode,
  type MajorAmountInput,
  type MinorUnits,
} from './types';

const DECIMAL_PATTERN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const RATE_SCALE = 10_000n; // 4 decimals for exchange rates (matches numeric(12,4))
const RATE_DECIMALS = 4;

/**
 * Parses a decimal string or finite number into exact scaled BigInt integer.
 * Avoids IEEE-754 float arithmetic drift completely.
 */
export function parseScaledDecimal(input: MajorAmountInput, decimals: number): bigint {
  const raw = typeof input === 'number' ? formatFiniteNumber(input, decimals + 4) : input.trim();

  if (!DECIMAL_PATTERN.test(raw)) {
    throw new Error(`Invalid decimal monetary input: "${String(input)}"`);
  }

  const isNegative = raw.startsWith('-');
  const unsigned = raw.startsWith('-') || raw.startsWith('+') ? raw.slice(1) : raw;
  const [wholePartRaw = '0', fracPartRaw = ''] = unsigned.split('.');

  const wholePart = wholePartRaw === '' ? '0' : wholePartRaw;
  const paddedFrac = fracPartRaw.padEnd(decimals + 1, '0');
  const keptFrac = paddedFrac.slice(0, decimals);
  const roundingDigit = Number(paddedFrac.charAt(decimals) || '0');

  let scaled = BigInt(wholePart) * 10n ** BigInt(decimals) + BigInt(keptFrac || '0');

  // Standard HALF_UP rounding on the discarded digit
  if (roundingDigit >= 5) {
    scaled += 1n;
  }

  return isNegative && scaled !== 0n ? -scaled : scaled;
}

function formatFiniteNumber(value: number, maxFractionDigits: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`Non-finite numeric value is not allowed: ${value}`);
  }
  // Using toFixed avoids scientific notation for normal monetary ranges
  return value.toFixed(maxFractionDigits).replace(/\.?0+$/, '') || '0';
}

/**
 * Exact BigInt division with HALF_UP rounding.
 */
export function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) {
    throw new Error('Division by zero in monetary calculation');
  }

  const negative = (numerator < 0n) !== (denominator < 0n);
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDen = denominator < 0n ? -denominator : denominator;

  const quotient = absNum / absDen;
  const remainder = absNum % absDen;

  const rounded = remainder * 2n >= absDen ? quotient + 1n : quotient;
  if (rounded === 0n) {
    return 0n;
  }
  return negative ? -rounded : rounded;
}

/**
 * Converts a major decimal amount (e.g. "19.99" or 12500) to minor integer units (céntimos/cents).
 */
export function toMinorUnits(amount: MajorAmountInput, _currency?: CurrencyCode): MinorUnits {
  return parseScaledDecimal(amount, MINOR_DECIMALS);
}

/**
 * Converts minor integer units back to canonical decimal string with 2 fraction digits.
 */
export function minorToMajorString(minor: MinorUnits): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  const whole = abs / MINOR_SCALE;
  const frac = (abs % MINOR_SCALE).toString().padStart(MINOR_DECIMALS, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
}

/**
 * Parses and validates an exchange rate (CRC per 1 USD) scaled to 4 decimal places.
 */
export function normalizeExchangeRate(rate: MajorAmountInput): {
  scaled: bigint;
  formatted: string;
} {
  const scaled = parseScaledDecimal(rate, RATE_DECIMALS);
  if (scaled <= 0n) {
    throw new Error(`Exchange rate must be strictly positive, received: ${String(rate)}`);
  }

  const whole = scaled / RATE_SCALE;
  const frac = (scaled % RATE_SCALE).toString().padStart(RATE_DECIMALS, '0');

  return {
    scaled,
    formatted: `${whole.toString()}.${frac}`,
  };
}

/**
 * Converts USD minor units (cents) to CRC minor units (céntimos) using CRC-per-USD rate.
 */
export function convertUsdToCrc(usdMinor: MinorUnits, crcPerUsdRate: MajorAmountInput): MinorUnits {
  const { scaled: rateScaled } = normalizeExchangeRate(crcPerUsdRate);
  return divideRoundHalfUp(usdMinor * rateScaled, RATE_SCALE);
}

/**
 * Converts CRC minor units (céntimos) to USD minor units (cents) using CRC-per-USD rate.
 */
export function convertCrcToUsd(crcMinor: MinorUnits, crcPerUsdRate: MajorAmountInput): MinorUnits {
  const { scaled: rateScaled } = normalizeExchangeRate(crcPerUsdRate);
  return divideRoundHalfUp(crcMinor * RATE_SCALE, rateScaled);
}

/**
 * Converts between CRC and USD minor units. Returns exact value when source === target.
 */
export function convertMoney(
  amountMinor: MinorUnits,
  from: CurrencyCode,
  to: CurrencyCode,
  crcPerUsdRate: MajorAmountInput,
): MinorUnits {
  if (from === to) {
    return amountMinor;
  }
  return from === 'USD'
    ? convertUsdToCrc(amountMinor, crcPerUsdRate)
    : convertCrcToUsd(amountMinor, crcPerUsdRate);
}
