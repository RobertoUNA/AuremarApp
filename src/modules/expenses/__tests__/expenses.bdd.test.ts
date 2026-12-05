import { describe, expect, it } from 'vitest';
import {
  calculatePeriodProfitSummary,
  ExpenseService,
  InMemoryExpenseRepository,
} from '@/modules/expenses';

describe('Feature: Operating Expenses & Real Net Profit Calculation', () => {
  it('Given CRC and USD operating expenses, When recorded, Then totals freeze in CRC and categorize cleanly', async () => {
    const service = new ExpenseService(new InMemoryExpenseRepository());

    await service.recordExpense({
      category: 'packaging',
      description: 'Cajas de unboxing y papel seda',
      currency: 'CRC',
      exchangeRateUsed: '500.00',
      amountMajor: '15000.00',
      paymentMethod: 'sinpe_movil',
    });

    await service.recordExpense({
      category: 'marketing',
      description: 'Pauta Meta Ads',
      currency: 'USD',
      exchangeRateUsed: '500.00',
      amountMajor: '20.00',
      paymentMethod: 'card',
    });

    const summary = await service.getSummary();
    expect(summary.totalExpenses).toBe(2);
    expect(summary.totalAmountCrcMinor).toBe(2_500_000n); // ₡15,000 + ₡10,000
    expect(summary.byCategoryCrcMinor.packaging).toBe(1_500_000n);
    expect(summary.byCategoryCrcMinor.marketing).toBe(1_000_000n);
  });

  it('Given sales summary and operating expenses, When calculating period profit, Then netProfit === netSales - COGS - expenses in CRC and USD', () => {
    const profit = calculatePeriodProfitSummary({
      sales: {
        totalSales: 4,
        totalUnitsSold: 10,
        totalGrossCrcMinor: 11_300_000n, // ₡113,000.00
        subtotalNetCrcMinor: 10_000_000n, // ₡100,000.00
        vatCollectedCrcMinor: 1_300_000n, // ₡13,000.00
        totalCogsCrcMinor: 4_500_000n, // ₡45,000.00
      },
      expenses: {
        totalExpenses: 2,
        totalAmountCrcMinor: 2_500_000n, // ₡25,000.00
        byCategoryCrcMinor: {
          packaging: 1_500_000n,
          shipping: 0n,
          marketing: 1_000_000n,
          platform: 0n,
          royalties: 0n,
          other: 0n,
        },
      },
      referenceSellRate: '500.00',
    });

    expect(profit.grossProfitCrcMinor).toBe(5_500_000n); // ₡55,000.00
    expect(profit.netProfitCrcMinor).toBe(3_000_000n); // ₡30,000.00
    expect(profit.netProfitUsdMinor).toBe(6_000n); // $60.00
  });
});
