import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    description: text('description'),
    categoryCode: text('category_code').notNull(),
    presentation: text('presentation'),
    imageUrl: text('image_url'),
    currency: text('currency').notNull().default('CRC'),
    priceNetMinor: bigint('price_net_minor', { mode: 'bigint' }).notNull(),
    vatRateBps: integer('vat_rate_bps').notNull().default(1300),
    priceVatMinor: bigint('price_vat_minor', { mode: 'bigint' }).notNull(),
    priceGrossMinor: bigint('price_gross_minor', { mode: 'bigint' }).notNull(),
    lastUnitCostCrcMinor: bigint('last_unit_cost_crc_minor', { mode: 'bigint' })
      .notNull()
      .default(sql`0`),
    avgUnitCostCrcMinor: bigint('avg_unit_cost_crc_minor', { mode: 'bigint' })
      .notNull()
      .default(sql`0`),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    minStockAlert: integer('min_stock_alert').notNull().default(5),
    status: text('status').notNull().default('active'),
    published: boolean('published').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_products_category_code').on(table.categoryCode),
    index('idx_products_status_published').on(table.status, table.published),
    check('chk_products_stock_non_negative', sql`${table.stockQuantity} >= 0`),
  ],
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
