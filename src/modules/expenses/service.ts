import { z } from 'zod';
import { convertMoney, normalizeExchangeRate, toMinorUnits } from '@/core/money';
import { DrizzleExpenseRepository, type ExpenseRepository } from './repository';
import type {
  ExpenseDateRangeFilter,
  ExpenseRecord,
  ExpensesSummary,
  RecordExpenseInput,
} from './types';

const recordExpenseSchema = z.object({
  expenseDate: z.date().optional(),
  category: z.enum(['packaging', 'shipping', 'marketing', 'platform', 'royalties', 'other']),
  description: z
    .string()
    .trim()
    .min(3, 'Describe el gasto operativo (mínimo 3 caracteres).')
    .max(200),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  exchangeRateUsed: z.union([z.string().trim().min(1), z.number().finite().positive()]),
  amountMajor: z.union([z.string().trim().min(1), z.number().finite().positive()]),
  paymentMethod: z
    .enum(['sinpe_movil', 'bank_transfer', 'cash', 'card', 'other'])
    .default('sinpe_movil'),
  receiptRef: z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  createdByUserId: z.string().trim().min(1).nullable().optional(),
});

export class ExpenseService {
  constructor(private readonly repository: ExpenseRepository = new DrizzleExpenseRepository()) {}

  async recordExpense(input: RecordExpenseInput): Promise<ExpenseRecord> {
    const parsed = recordExpenseSchema.parse(input);
    const { formatted: frozenRate } = normalizeExchangeRate(parsed.exchangeRateUsed);
    const amountOriginalMinor = toMinorUnits(parsed.amountMajor, parsed.currency);

    if (amountOriginalMinor <= 0n) {
      throw new Error('El monto del gasto debe ser mayor que cero.');
    }

    const amountCrcMinor = convertMoney(
      amountOriginalMinor,
      parsed.currency,
      'CRC',
      frozenRate,
    );

    return this.repository.recordExpense({
      expenseDate: parsed.expenseDate ?? new Date(),
      category: parsed.category,
      description: parsed.description,
      currency: parsed.currency,
      exchangeRateUsed: frozenRate,
      amountOriginalMinor,
      amountCrcMinor,
      paymentMethod: parsed.paymentMethod,
      receiptRef: parsed.receiptRef ?? null,
      notes: parsed.notes ?? null,
      createdByUserId: parsed.createdByUserId ?? null,
    });
  }

  async listExpenses(limit: number = 50): Promise<ExpenseRecord[]> {
    return this.repository.listExpenses(limit);
  }

  async getSummary(range?: ExpenseDateRangeFilter): Promise<ExpensesSummary> {
    return this.repository.getSummary(range);
  }
}

export function createExpenseService(repository?: ExpenseRepository): ExpenseService {
  return new ExpenseService(repository);
}
