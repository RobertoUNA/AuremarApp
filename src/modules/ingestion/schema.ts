import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Staging de importación por lotes. Nada de estas tablas modifica inventario:
 * solo al confirmar se crean compras, movimientos de inventario y gastos.
 */
export const importBatches = pgTable(
  'import_batches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    status: text('status').notNull().default('draft'), // draft | confirmed | discarded
    sourceFilename: text('source_filename').notNull(),
    fileSha256: text('file_sha256').notNull(),
    createdByUserId: text('created_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    summary: jsonb('summary'),
  },
  (table) => [
    index('idx_import_batches_status_created').on(table.status, table.createdAt),
    index('idx_import_batches_file_sha').on(table.fileSha256),
    check(
      'chk_import_batches_status',
      sql`${table.status} in ('draft', 'confirmed', 'discarded')`,
    ),
  ],
);

export const importInvoices = pgTable(
  'import_invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull(),
    invoiceNumberNormalized: text('invoice_number_normalized').notNull(),
    invoiceDate: timestamp('invoice_date', { withTimezone: true }).notNull(),
    supplierName: text('supplier_name'),
    supplierId: text('supplier_id'),
    currency: text('currency').notNull().default('CRC'),
    exchangeRateUsed: numeric('exchange_rate_used', { precision: 12, scale: 4 }).notNull(),
    declaredTotalMinor: bigint('declared_total_minor', { mode: 'bigint' }),
    computedTotalMinor: bigint('computed_total_minor', { mode: 'bigint' }).notNull(),
    status: text('status').notNull().default('staged'), // staged | blocked_duplicate | excluded | confirmed
    purchaseId: uuid('purchase_id'),
    issues: jsonb('issues').notNull().default(sql`'[]'::jsonb`),
    notes: text('notes'),
  },
  (table) => [
    // Un mismo número de factura aparece una sola vez por lote.
    uniqueIndex('uq_import_invoices_batch_number').on(table.batchId, table.invoiceNumberNormalized),
    index('idx_import_invoices_number').on(table.invoiceNumberNormalized),
    check(
      'chk_import_invoices_status',
      sql`${table.status} in ('staged', 'blocked_duplicate', 'excluded', 'confirmed')`,
    ),
  ],
);

export const importLines = pgTable(
  'import_lines',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => importInvoices.id, { onDelete: 'cascade' }),
    rowNumber: integer('row_number').notNull(),
    raw: jsonb('raw').notNull(),
    productNameRaw: text('product_name_raw').notNull(),
    barcode: text('barcode'),
    sku: text('sku'),
    quantity: integer('quantity').notNull(),
    unitBaseMinor: bigint('unit_base_minor', { mode: 'bigint' }).notNull(),
    taxBps: integer('tax_bps').notNull().default(0),
    taxIncluded: boolean('tax_included').notNull().default(false),
    unitTotalMinor: bigint('unit_total_minor', { mode: 'bigint' }).notNull(),
    lineTotalMinor: bigint('line_total_minor', { mode: 'bigint' }).notNull(),
    destination: text('destination').notNull(), // inventory | personal | operating_expense
    expenseCategory: text('expense_category'),
    expensePaymentMethod: text('expense_payment_method'),
    matchStatus: text('match_status').notNull().default('new'), // matched | new | needs_review
    matchMethod: text('match_method'), // barcode | sku | name_exact | name_fuzzy | manual
    productId: uuid('product_id'),
    suggestions: jsonb('suggestions').notNull().default(sql`'[]'::jsonb`),
    newProductDraft: jsonb('new_product_draft'),
    priceAlert: jsonb('price_alert'),
    alertAcknowledged: boolean('alert_acknowledged').notNull().default(false),
    issues: jsonb('issues').notNull().default(sql`'[]'::jsonb`),
    expenseId: uuid('expense_id'),
  },
  (table) => [
    index('idx_import_lines_invoice').on(table.invoiceId),
    check('chk_import_lines_qty_positive', sql`${table.quantity} > 0`),
    check(
      'chk_import_lines_destination',
      sql`${table.destination} in ('inventory', 'personal', 'operating_expense')`,
    ),
    check(
      'chk_import_lines_match_status',
      sql`${table.matchStatus} in ('matched', 'new', 'needs_review')`,
    ),
  ],
);

export type ImportBatchRow = typeof importBatches.$inferSelect;
export type NewImportBatchRow = typeof importBatches.$inferInsert;
export type ImportInvoiceRow = typeof importInvoices.$inferSelect;
export type NewImportInvoiceRow = typeof importInvoices.$inferInsert;
export type ImportLineRow = typeof importLines.$inferSelect;
export type NewImportLineRow = typeof importLines.$inferInsert;
