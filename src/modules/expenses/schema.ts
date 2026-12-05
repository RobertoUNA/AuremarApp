import { bigint, index, numeric, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    expenseDate: timestamp('expense_date', { withTimezone: true }).notNull().defaultNow(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    currency: text('currency').notNull().default('CRC'),
    exchangeRateUsed: numeric('exchange_rate_used', { precision: 12, scale: 4 }).notNull(),
    amountOriginalMinor: bigint('amount_original_minor', { mode: 'bigint' }).notNull(),
    amountCrcMinor: bigint('amount_crc_minor', { mode: 'bigint' }).notNull(),
    paymentMethod: text('payment_method').notNull().default('sinpe_movil'),
    receiptRef: text('receipt_ref'),
    notes: text('notes'),
    createdByUserId: text('created_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_expenses_expense_date').on(table.expenseDate),
    index('idx_expenses_category').on(table.category),
  ],
);

export type ExpenseRow = typeof expenses.$inferSelect;
export type NewExpenseRow = typeof expenses.$inferInsert;
