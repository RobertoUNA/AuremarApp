import { and, desc, gte, lte } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import type { CurrencyCode, MinorUnits } from '@/core/money';
import type { PaymentMethod } from '@/modules/sales/types';
import { expenses, type ExpenseRow } from './schema';
import type {
  ExpenseCategory,
  ExpenseDateRangeFilter,
  ExpenseRecord,
  ExpensesSummary,
} from './types';

export interface CreateExpensePersistenceData {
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
}

export interface ExpenseRepository {
  recordExpense(data: CreateExpensePersistenceData): Promise<ExpenseRecord>;
  listExpenses(limit?: number): Promise<ExpenseRecord[]>;
  getSummary(range?: ExpenseDateRangeFilter): Promise<ExpensesSummary>;
}

function mapExpenseRow(row: ExpenseRow): ExpenseRecord {
  return {
    id: row.id,
    expenseDate: row.expenseDate,
    category: row.category as ExpenseCategory,
    description: row.description,
    currency: row.currency as CurrencyCode,
    exchangeRateUsed: row.exchangeRateUsed,
    amountOriginalMinor: row.amountOriginalMinor,
    amountCrcMinor: row.amountCrcMinor,
    paymentMethod: row.paymentMethod as PaymentMethod,
    receiptRef: row.receiptRef,
    notes: row.notes,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
  };
}

function buildExpensesSummary(records: readonly ExpenseRecord[]): ExpensesSummary {
  const byCategory: Record<ExpenseCategory, MinorUnits> = {
    packaging: 0n,
    shipping: 0n,
    marketing: 0n,
    platform: 0n,
    other: 0n,
  };

  let totalAmountCrcMinor = 0n;
  for (const item of records) {
    totalAmountCrcMinor += item.amountCrcMinor;
    byCategory[item.category] = (byCategory[item.category] ?? 0n) + item.amountCrcMinor;
  }

  return {
    totalExpenses: records.length,
    totalAmountCrcMinor,
    byCategoryCrcMinor: byCategory,
  };
}

export class DrizzleExpenseRepository implements ExpenseRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async recordExpense(data: CreateExpensePersistenceData): Promise<ExpenseRecord> {
    const [inserted] = await this.database
      .insert(expenses)
      .values({
        expenseDate: data.expenseDate,
        category: data.category,
        description: data.description,
        currency: data.currency,
        exchangeRateUsed: data.exchangeRateUsed,
        amountOriginalMinor: data.amountOriginalMinor,
        amountCrcMinor: data.amountCrcMinor,
        paymentMethod: data.paymentMethod,
        receiptRef: data.receiptRef,
        notes: data.notes,
        createdByUserId: data.createdByUserId,
      })
      .returning();

    if (!inserted) {
      throw new Error('Failed to create expense record');
    }

    return mapExpenseRow(inserted);
  }

  async listExpenses(limit: number = 50): Promise<ExpenseRecord[]> {
    const rows = await this.database
      .select()
      .from(expenses)
      .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
      .limit(limit);

    return rows.map(mapExpenseRow);
  }

  async getSummary(range?: ExpenseDateRangeFilter): Promise<ExpensesSummary> {
    const conditions = [];
    if (range?.from) {
      conditions.push(gte(expenses.expenseDate, range.from));
    }
    if (range?.to) {
      conditions.push(lte(expenses.expenseDate, range.to));
    }

    const rows = await this.database
      .select()
      .from(expenses)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    return buildExpensesSummary(rows.map(mapExpenseRow));
  }
}

export class InMemoryExpenseRepository implements ExpenseRepository {
  readonly records: ExpenseRecord[] = [];

  async recordExpense(data: CreateExpensePersistenceData): Promise<ExpenseRecord> {
    const record: ExpenseRecord = {
      id: crypto.randomUUID(),
      expenseDate: data.expenseDate,
      category: data.category,
      description: data.description,
      currency: data.currency,
      exchangeRateUsed: data.exchangeRateUsed,
      amountOriginalMinor: data.amountOriginalMinor,
      amountCrcMinor: data.amountCrcMinor,
      paymentMethod: data.paymentMethod,
      receiptRef: data.receiptRef,
      notes: data.notes,
      createdByUserId: data.createdByUserId,
      createdAt: new Date(),
    };
    this.records.push(record);
    return record;
  }

  async listExpenses(limit: number = 50): Promise<ExpenseRecord[]> {
    return [...this.records]
      .sort((a, b) => b.expenseDate.getTime() - a.expenseDate.getTime())
      .slice(0, limit);
  }

  async getSummary(range?: ExpenseDateRangeFilter): Promise<ExpensesSummary> {
    const filtered = this.records.filter((item) => {
      if (range?.from && item.expenseDate < range.from) return false;
      if (range?.to && item.expenseDate > range.to) return false;
      return true;
    });
    return buildExpensesSummary(filtered);
  }
}
