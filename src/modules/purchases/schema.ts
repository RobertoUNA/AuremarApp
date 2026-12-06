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
import { products } from '@/modules/catalog/schema';

/** Catálogo simple de proveedores (sin pagos, saldos ni vencimientos). */
export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    nameNormalized: text('name_normalized').notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('uq_suppliers_name_normalized').on(table.nameNormalized)],
);

export const purchases = pgTable(
  'purchases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    purchaseDate: timestamp('purchase_date', { withTimezone: true }).notNull().defaultNow(),
    currency: text('currency').notNull().default('CRC'),
    exchangeRateUsed: numeric('exchange_rate_used', { precision: 12, scale: 4 }).notNull(),
    totalPaidOriginalMinor: bigint('total_paid_original_minor', { mode: 'bigint' }).notNull(),
    totalPaidCrcMinor: bigint('total_paid_crc_minor', { mode: 'bigint' }).notNull(),
    taxRateInformativeBps: integer('tax_rate_informative_bps'),
    taxAmountInformativeMinor: bigint('tax_amount_informative_minor', { mode: 'bigint' }),
    sourceDocumentRef: text('source_document_ref'),
    sourceChannel: text('source_channel').notNull().default('manual'),
    supplierId: text('supplier_id'),
    notes: text('notes'),
    rawMetadata: jsonb('raw_metadata'),
    createdByUserId: text('created_by_user_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_purchases_purchase_date').on(table.purchaseDate),
    // Una factura no puede registrarse dos veces (normalizada: trim + mayúsculas).
    uniqueIndex('uq_purchases_invoice_ref')
      .on(sql`upper(btrim(${table.sourceDocumentRef}))`)
      .where(sql`${table.sourceDocumentRef} is not null`),
  ],
);

export const purchaseItems = pgTable(
  'purchase_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    purchaseId: uuid('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    finalUnitCostOriginalMinor: bigint('final_unit_cost_original_minor', {
      mode: 'bigint',
    }).notNull(),
    finalUnitCostCrcMinor: bigint('final_unit_cost_crc_minor', { mode: 'bigint' }).notNull(),
    lineTotalOriginalMinor: bigint('line_total_original_minor', { mode: 'bigint' }).notNull(),
    lineTotalCrcMinor: bigint('line_total_crc_minor', { mode: 'bigint' }).notNull(),
  },
  (table) => [
    index('idx_purchase_items_purchase').on(table.purchaseId),
    index('idx_purchase_items_product').on(table.productId),
    check('chk_purchase_items_qty_positive', sql`${table.quantity} > 0`),
  ],
);

export type PurchaseRow = typeof purchases.$inferSelect;
export type NewPurchaseRow = typeof purchases.$inferInsert;
export type SupplierRow = typeof suppliers.$inferSelect;
export type PurchaseItemRow = typeof purchaseItems.$inferSelect;
export type NewPurchaseItemRow = typeof purchaseItems.$inferInsert;
