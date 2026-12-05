import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { products } from '@/modules/catalog/schema';

export const sales = pgTable(
  'sales',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleDate: timestamp('sale_date', { withTimezone: true }).notNull().defaultNow(),
    channel: text('channel').notNull().default('whatsapp'),
    paymentMethod: text('payment_method').notNull().default('sinpe_movil'),
    paymentReference: text('payment_reference'),
    customerName: text('customer_name'),
    currency: text('currency').notNull().default('CRC'),
    exchangeRateUsed: numeric('exchange_rate_used', { precision: 12, scale: 4 }).notNull(),
    subtotalNetOriginalMinor: bigint('subtotal_net_original_minor', {
      mode: 'bigint',
    }).notNull(),
    vatOriginalMinor: bigint('vat_original_minor', { mode: 'bigint' }).notNull(),
    totalGrossOriginalMinor: bigint('total_gross_original_minor', {
      mode: 'bigint',
    }).notNull(),
    subtotalNetCrcMinor: bigint('subtotal_net_crc_minor', { mode: 'bigint' }).notNull(),
    vatCrcMinor: bigint('vat_crc_minor', { mode: 'bigint' }).notNull(),
    totalGrossCrcMinor: bigint('total_gross_crc_minor', { mode: 'bigint' }).notNull(),
    totalCogsCrcMinor: bigint('total_cogs_crc_minor', { mode: 'bigint' }).notNull(),
    notes: text('notes'),
    createdByUserId: text('created_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_sales_sale_date').on(table.saleDate)],
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitPriceGrossOriginalMinor: bigint('unit_price_gross_original_minor', {
      mode: 'bigint',
    }).notNull(),
    vatRateBps: integer('vat_rate_bps').notNull().default(1300),
    lineNetOriginalMinor: bigint('line_net_original_minor', { mode: 'bigint' }).notNull(),
    lineVatOriginalMinor: bigint('line_vat_original_minor', { mode: 'bigint' }).notNull(),
    lineGrossOriginalMinor: bigint('line_gross_original_minor', { mode: 'bigint' }).notNull(),
    lineGrossCrcMinor: bigint('line_gross_crc_minor', { mode: 'bigint' }).notNull(),
    unitCostCrcSnapshotMinor: bigint('unit_cost_crc_snapshot_minor', {
      mode: 'bigint',
    }).notNull(),
    lineCogsCrcMinor: bigint('line_cogs_crc_minor', { mode: 'bigint' }).notNull(),
  },
  (table) => [
    index('idx_sale_items_sale').on(table.saleId),
    index('idx_sale_items_product').on(table.productId),
    check('chk_sale_items_qty_positive', sql`${table.quantity} > 0`),
  ],
);

export type SaleRow = typeof sales.$inferSelect;
export type SaleItemRow = typeof saleItems.$inferSelect;
