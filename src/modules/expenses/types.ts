import type { CurrencyCode, MajorAmountInput, MinorUnits } from '@/core/money';
import type { DateRangeFilter, PaymentMethod } from '@/modules/sales/types';

export type ExpenseCategory =
  | 'packaging'
  | 'shipping'
  | 'marketing'
  | 'platform'
  | 'other';

export interface ExpenseRecord {
  readonly id: string;
  readonly expenseDate: Date;
  readonly category: ExpenseCategory;
  readonly description: string;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly amountOriginalMinor: MinorUnits;
  readonly amountCrcMinor: MinorUnits;
  readonly paymentMethod: PaymentMethod;
  readonly receiptRef: string | null;
  readonly notes: string | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

export interface RecordExpenseInput {
  readonly expenseDate?: Date;
  readonly category: ExpenseCategory;
  readonly description: string;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: MajorAmountInput;
  readonly amountMajor: MajorAmountInput;
  readonly paymentMethod?: PaymentMethod;
  readonly receiptRef?: string | null;
  readonly notes?: string | null;
  readonly createdByUserId?: string | null;
}

export interface ExpensesSummary {
  readonly totalExpenses: number;
  readonly totalAmountCrcMinor: MinorUnits;
  readonly byCategoryCrcMinor: Readonly<Record<ExpenseCategory, MinorUnits>>;
}

export type ExpenseDateRangeFilter = DateRangeFilter;
