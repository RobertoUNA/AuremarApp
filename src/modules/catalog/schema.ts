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
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sku: text('sku').notNull().unique(),
    name: text('name').notNull(),
    barcode: text('barcode'),
    brand: text('brand'),
    description: text('description'),
    categoryCode: text('category_code').notNull(),
    productTypeCode: text('product_type_code'),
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
    uniqueIndex('uq_products_barcode')
      .on(table.barcode)
      .where(sql`${table.barcode} is not null`),
    index('idx_products_brand').on(table.brand),
    index('idx_products_category_code').on(table.categoryCode),
    index('idx_products_product_type_code').on(table.productTypeCode),
    index('idx_products_status_published').on(table.status, table.published),
    check('chk_products_stock_non_negative', sql`${table.stockQuantity} >= 0`),
  ],
);

export const catalogTaxonomies = pgTable(
  'catalog_taxonomies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    groupKey: text('group_key').notNull(),
    code: text('code').notNull(),
    label: text('label').notNull(),
    description: text('description'),
    active: boolean('active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_catalog_taxonomies_group_code').on(table.groupKey, table.code),
    index('idx_catalog_taxonomies_group_active').on(table.groupKey, table.active, table.sortOrder),
  ],
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
export type CatalogTaxonomyRow = typeof catalogTaxonomies.$inferSelect;
export type NewCatalogTaxonomyRow = typeof catalogTaxonomies.$inferInsert;
