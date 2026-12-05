import { convertMoney, type MajorAmountInput, type MinorUnits } from '@/core/money';
import type { SalesSummary } from '@/modules/sales/types';
import type { ExpensesSummary } from './types';

export interface PeriodProfitSummary {
  readonly grossSalesCrcMinor: MinorUnits;
  readonly netSalesCrcMinor: MinorUnits;
  readonly vatCollectedCrcMinor: MinorUnits;
  readonly cogsCrcMinor: MinorUnits;
  readonly grossProfitCrcMinor: MinorUnits;
  readonly operatingExpensesCrcMinor: MinorUnits;
  readonly netProfitCrcMinor: MinorUnits;
  readonly netProfitUsdMinor: MinorUnits;
  readonly grossSalesUsdMinor: MinorUnits;
}

/**
 * Computes real executive profit in CRC and USD:
 *   grossProfit = netSales (excl. 13% VAT) - COGS
 *   netProfit   = grossProfit - operatingExpenses
 */
export function calculatePeriodProfitSummary(params: {
  readonly sales: SalesSummary;
  readonly expenses: ExpensesSummary;
  readonly referenceSellRate: MajorAmountInput;
}): PeriodProfitSummary {
  const grossSalesCrcMinor = params.sales.totalGrossCrcMinor;
  const netSalesCrcMinor = params.sales.subtotalNetCrcMinor;
  const vatCollectedCrcMinor = params.sales.vatCollectedCrcMinor;
  const cogsCrcMinor = params.sales.totalCogsCrcMinor;
  const grossProfitCrcMinor = netSalesCrcMinor - cogsCrcMinor;
  const operatingExpensesCrcMinor = params.expenses.totalAmountCrcMinor;
  const netProfitCrcMinor = grossProfitCrcMinor - operatingExpensesCrcMinor;

  const grossSalesUsdMinor = convertMoney(
    grossSalesCrcMinor,
    'CRC',
    'USD',
    params.referenceSellRate,
  );
  const netProfitUsdMinor = convertMoney(
    netProfitCrcMinor,
    'CRC',
    'USD',
    params.referenceSellRate,
  );

  return {
    grossSalesCrcMinor,
    netSalesCrcMinor,
    vatCollectedCrcMinor,
    cogsCrcMinor,
    grossProfitCrcMinor,
    operatingExpensesCrcMinor,
    netProfitCrcMinor,
    netProfitUsdMinor,
    grossSalesUsdMinor,
  };
}
