import {
  boolean,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    baseCurrency: text('base_currency').notNull().default('USD'),
    quoteCurrency: text('quote_currency').notNull().default('CRC'),
    buyRate: numeric('buy_rate', { precision: 12, scale: 4 }).notNull(),
    sellRate: numeric('sell_rate', { precision: 12, scale: 4 }).notNull(),
    source: text('source').notNull(),
    indicatorDate: text('indicator_date').notNull(),
    isManualOverride: boolean('is_manual_override').notNull().default(false),
    notes: text('notes'),
    createdByUserId: text('created_by_user_id'),
    rawPayload: jsonb('raw_payload'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_exchange_rates_pair_fetched_at').on(
      table.baseCurrency,
      table.quoteCurrency,
      table.fetchedAt,
    ),
  ],
);

export type ExchangeRateRow = typeof exchangeRates.$inferSelect;
export type NewExchangeRateRow = typeof exchangeRates.$inferInsert;
