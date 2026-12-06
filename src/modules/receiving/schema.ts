import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { products } from '@/modules/catalog/schema';

/**
 * Conteos físicos de recepción (Conciliación v2).
 * Compara unidades esperadas (de 1 o varias compras) vs. unidades escaneadas físicamente.
 */
export const receivingCounts = pgTable(
  'receiving_counts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: text('title').notNull(),
    status: text('status').notNull().default('open'), // open | closed | cancelled
    purchaseIds: jsonb('purchase_ids').notNull().default(sql`'[]'::jsonb`),
    notes: text('notes'),
    summary: jsonb('summary'),
    createdByUserId: text('created_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_receiving_counts_status_created').on(table.status, table.createdAt),
    check('chk_receiving_counts_status', sql`${table.status} in ('open', 'closed', 'cancelled')`),
  ],
);

export const receivingCountLines = pgTable(
  'receiving_count_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    countId: uuid('count_id')
      .notNull()
      .references(() => receivingCounts.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    barcodeScanned: text('barcode_scanned'),
    productNameSnapshot: text('product_name_snapshot').notNull(),
    productSkuSnapshot: text('product_sku_snapshot'),
    expectedQty: integer('expected_qty').notNull().default(0),
    receivedQty: integer('received_qty').notNull().default(0),
    resolution: text('resolution').notNull().default('pending'), // pending | matched | adjust_stock | ignore_personal | leave_pending
    resolutionNotes: text('resolution_notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_receiving_count_lines_count').on(table.countId),
    check('chk_receiving_lines_expected_non_negative', sql`${table.expectedQty} >= 0`),
    check('chk_receiving_lines_received_non_negative', sql`${table.receivedQty} >= 0`),
    check(
      'chk_receiving_lines_resolution',
      sql`${table.resolution} in ('pending', 'matched', 'adjust_stock', 'ignore_personal', 'leave_pending')`,
    ),
  ],
);

export type ReceivingCountRow = typeof receivingCounts.$inferSelect;
export type NewReceivingCountRow = typeof receivingCounts.$inferInsert;
export type ReceivingCountLineRow = typeof receivingCountLines.$inferSelect;
export type NewReceivingCountLineRow = typeof receivingCountLines.$inferInsert;
