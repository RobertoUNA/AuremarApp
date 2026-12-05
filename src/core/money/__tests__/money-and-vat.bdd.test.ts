import { describe, expect, it } from 'vitest';
import {
  calculateVatFromNet,
  convertCrcToUsd,
  convertMoney,
  convertUsdToCrc,
  EXEMPT_VAT_BPS,
  extractVatFromGross,
  formatMoney,
  freezeTransactionAmount,
  minorToMajorString,
  REDUCED_CR_VAT_7_BPS,
  STANDARD_CR_VAT_BPS,
  toMinorUnits,
} from '@/core/money';

describe('Feature: Costa Rica Monetary Arithmetic, Freezing & 13% VAT Engine', () => {
  describe('Scenario: Exact minor unit parsing without IEEE-754 float drift', () => {
    it('Given decimal inputs prone to binary float errors, When parsed to minor units, Then exact integer céntimos/cents are produced', () => {
      expect(toMinorUnits('19.99', 'USD')).toBe(1999n);
      expect(toMinorUnits(19.99, 'USD')).toBe(1999n);
      expect(toMinorUnits('0.1', 'USD') + toMinorUnits('0.2', 'USD')).toBe(30n);
      expect(minorToMajorString(toMinorUnits('12500.50', 'CRC'))).toBe('12500.50');
      expect(toMinorUnits('445.265', 'CRC')).toBe(44527n); // HALF_UP rounding
    });

    it('Given invalid or non-finite monetary strings, When parsed, Then an explicit error is thrown', () => {
      expect(() => toMinorUnits('abc', 'CRC')).toThrow();
      expect(() => toMinorUnits(Number.NaN, 'USD')).toThrow();
    });
  });

  describe('Scenario: Bi-directional CRC <-> USD conversions with HALF_UP rounding', () => {
    it('Given a CRC-per-USD rate of 445.26, When converting $25.00 USD to CRC, Then it computes exact ₡11,131.50', () => {
      const usdMinor = toMinorUnits('25.00', 'USD');
      const crcMinor = convertUsdToCrc(usdMinor, '445.26');

      expect(crcMinor).toBe(1_113_150n);
      expect(minorToMajorString(crcMinor)).toBe('11131.50');
    });

    it('Given a CRC amount, When converting CRC to USD, Then HALF_UP rounding keeps exact cent precision', () => {
      const crcMinor = toMinorUnits('11131.50', 'CRC');
      const usdMinor = convertCrcToUsd(crcMinor, 445.26);

      expect(usdMinor).toBe(2500n);
      expect(convertMoney(50000n, 'CRC', 'CRC', 445.26)).toBe(50000n);
    });
  });

  describe('Scenario: Immutable transaction exchange rate freezing', () => {
    it('Given a USD purchase at rate 445.26, When frozen, Then original minor, normalized rate, and consolidated CRC minor are captured', () => {
      const snapshot = freezeTransactionAmount({
        currency: 'USD',
        amountOriginalMinor: toMinorUnits('49.95', 'USD'),
        exchangeRateUsed: 445.26,
      });

      expect(snapshot).toEqual({
        currency: 'USD',
        amountOriginalMinor: 4995n,
        exchangeRateUsed: '445.2600',
        amountCrcMinor: 2_224_074n, // 49.95 * 445.26 = 22240.737 -> 22240.74
      });
    });

    it('Given a CRC transaction, When frozen, Then amountCrcMinor matches amountOriginalMinor exactly', () => {
      const snapshot = freezeTransactionAmount({
        currency: 'CRC',
        amountOriginalMinor: toMinorUnits('15800.00', 'CRC'),
        exchangeRateUsed: '445.26',
      });

      expect(snapshot.amountOriginalMinor).toBe(1_580_000n);
      expect(snapshot.amountCrcMinor).toBe(1_580_000n);
      expect(snapshot.exchangeRateUsed).toBe('445.2600');
    });
  });

  describe('Scenario: Costa Rica 13% VAT calculation and gross extraction invariant', () => {
    it('Given a net price of ₡10,000.00, When calculating 13% VAT, Then net is ₡10,000.00, VAT is ₡1,300.00, and gross is ₡11,300.00', () => {
      const breakdown = calculateVatFromNet(toMinorUnits('10000.00', 'CRC'), 'CRC');

      expect(breakdown.rateBps).toBe(STANDARD_CR_VAT_BPS);
      expect(breakdown.netMinor).toBe(1_000_000n);
      expect(breakdown.vatMinor).toBe(130_000n);
      expect(breakdown.grossMinor).toBe(1_130_000n);
      expect(breakdown.netMinor + breakdown.vatMinor).toBe(breakdown.grossMinor);
    });

    it('Given gross VAT-included prices including odd amounts, When extracting 13% VAT, Then netMinor + vatMinor === grossMinor always holds', () => {
      const oddAmounts: Array<[string, 'CRC' | 'USD']> = [
        ['11300.00', 'CRC'],
        ['10000.00', 'CRC'],
        ['1999.00', 'CRC'],
        ['3500.00', 'CRC'],
        ['14.99', 'USD'],
      ];

      for (const [amount, currency] of oddAmounts) {
        const gross = toMinorUnits(amount, currency);
        const extracted = extractVatFromGross(gross, currency, STANDARD_CR_VAT_BPS);
        expect(extracted.netMinor + extracted.vatMinor).toBe(extracted.grossMinor);
        expect(extracted.grossMinor).toBe(gross);
        expect(extracted.vatMinor).toBeGreaterThan(0n);
      }
    });

    it('Given informative purchase VAT rates (7% or 0%), When calculated, Then exact reduced/exempt breakdown is returned', () => {
      const reduced7 = calculateVatFromNet(toMinorUnits('1000.00', 'CRC'), 'CRC', REDUCED_CR_VAT_7_BPS);
      expect(reduced7.vatMinor).toBe(7_000n);
      expect(reduced7.grossMinor).toBe(107_000n);

      const exempt = extractVatFromGross(toMinorUnits('5000.00', 'CRC'), 'CRC', EXEMPT_VAT_BPS);
      expect(exempt.netMinor).toBe(500_000n);
      expect(exempt.vatMinor).toBe(0n);
    });
  });

  describe('Scenario: Deterministic formatting for CRC (₡) and USD ($)', () => {
    it('Given minor units in CRC and USD, When formatted, Then proper currency symbols and decimals are rendered', () => {
      const crc = formatMoney(toMinorUnits('12500.50', 'CRC'), 'CRC');
      const usd = formatMoney(toMinorUnits('24.95', 'USD'), 'USD');

      expect(crc).toContain('₡');
      expect(crc).toContain('12');
      expect(usd).toBe('$24.95');
    });
  });
});
