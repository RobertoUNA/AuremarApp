import { and, asc, eq, gte } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import type { CurrencyCode, MinorUnits } from '@/core/money';
import { inventoryMovements } from '@/modules/inventory/schema';
import type { InventoryMovementRecord } from '@/modules/inventory/types';
import { products, type ProductRow } from './schema';
import {
  DuplicateSkuError,
  type ListProductsFilter,
  type ProductRecord,
  type ProductStatus,
} from './types';

export interface CreateProductPersistenceData {
  readonly sku: string;
  readonly name: string;
  readonly description: string | null;
  readonly categoryCode: string;
  readonly presentation: string | null;
  readonly imageUrl: string | null;
  readonly currency: CurrencyCode;
  readonly priceNetMinor: MinorUnits;
  readonly vatRateBps: number;
  readonly priceVatMinor: MinorUnits;
  readonly priceGrossMinor: MinorUnits;
  readonly stockQuantity: number;
  readonly minStockAlert: number;
  readonly status: ProductStatus;
  readonly published: boolean;
}

export interface UpdateProductPersistenceData {
  readonly sku: string;
  readonly name: string;
  readonly description: string | null;
  readonly categoryCode: string;
  readonly presentation: string | null;
  readonly imageUrl: string | null;
  readonly currency: CurrencyCode;
  readonly priceNetMinor: MinorUnits;
  readonly vatRateBps: number;
  readonly priceVatMinor: MinorUnits;
  readonly priceGrossMinor: MinorUnits;
  readonly minStockAlert: number;
  readonly status: ProductStatus;
  readonly published: boolean;
}

export interface InitialStockMovementData {
  readonly quantity: number;
  readonly reason: string;
  readonly createdByUserId: string | null;
}

export interface CatalogRepository {
  list(filter?: ListProductsFilter): Promise<ProductRecord[]>;
  findById(id: string): Promise<ProductRecord | null>;
  findBySku(sku: string): Promise<ProductRecord | null>;
  create(
    data: CreateProductPersistenceData,
    initialMovement?: InitialStockMovementData,
  ): Promise<ProductRecord>;
  update(id: string, data: UpdateProductPersistenceData): Promise<ProductRecord | null>;
}

export function mapProductRowToRecord(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    categoryCode: row.categoryCode,
    presentation: row.presentation,
    imageUrl: row.imageUrl,
    currency: row.currency as CurrencyCode,
    priceNetMinor: row.priceNetMinor,
    vatRateBps: row.vatRateBps,
    priceVatMinor: row.priceVatMinor,
    priceGrossMinor: row.priceGrossMinor,
    lastUnitCostCrcMinor: row.lastUnitCostCrcMinor,
    avgUnitCostCrcMinor: row.avgUnitCostCrcMinor,
    stockQuantity: row.stockQuantity,
    minStockAlert: row.minStockAlert,
    status: row.status as ProductStatus,
    published: row.published,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function applyInMemoryFilter(
  records: readonly ProductRecord[],
  filter?: ListProductsFilter,
): ProductRecord[] {
  const searchTerm = filter?.search?.trim().toLowerCase() ?? '';
  const category = filter?.categoryCode?.trim().toUpperCase();

  return records
    .filter((item) => {
      if (filter?.status && item.status !== filter.status) return false;
      if (filter?.publishedOnly && !item.published) return false;
      if (filter?.inStockOnly && item.stockQuantity <= 0) return false;
      if (category && item.categoryCode !== category) return false;
      if (searchTerm) {
        const haystack = [item.name, item.sku, item.categoryCode, item.presentation ?? '']
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(searchTerm)) return false;
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export class DrizzleCatalogRepository implements CatalogRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async list(filter?: ListProductsFilter): Promise<ProductRecord[]> {
    const conditions = [];

    if (filter?.status) {
      conditions.push(eq(products.status, filter.status));
    }
    if (filter?.publishedOnly) {
      conditions.push(eq(products.published, true));
    }
    if (filter?.inStockOnly) {
      conditions.push(gte(products.stockQuantity, 1));
    }
    if (filter?.categoryCode) {
      conditions.push(eq(products.categoryCode, filter.categoryCode.trim().toUpperCase()));
    }

    const rows = await this.database
      .select()
      .from(products)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(products.name));

    const mapped = rows.map(mapProductRowToRecord);
    if (!filter?.search) {
      return mapped;
    }
    return applyInMemoryFilter(mapped, { search: filter.search });
  }

  async findById(id: string): Promise<ProductRecord | null> {
    const [row] = await this.database.select().from(products).where(eq(products.id, id)).limit(1);
    return row ? mapProductRowToRecord(row) : null;
  }

  async findBySku(sku: string): Promise<ProductRecord | null> {
    const [row] = await this.database
      .select()
      .from(products)
      .where(eq(products.sku, sku.trim().toUpperCase()))
      .limit(1);
    return row ? mapProductRowToRecord(row) : null;
  }

  async create(
    data: CreateProductPersistenceData,
    initialMovement?: InitialStockMovementData,
  ): Promise<ProductRecord> {
    return this.database.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(products)
        .values({
          sku: data.sku,
          name: data.name,
          description: data.description,
          categoryCode: data.categoryCode,
          presentation: data.presentation,
          imageUrl: data.imageUrl,
          currency: data.currency,
          priceNetMinor: data.priceNetMinor,
          vatRateBps: data.vatRateBps,
          priceVatMinor: data.priceVatMinor,
          priceGrossMinor: data.priceGrossMinor,
          stockQuantity: data.stockQuantity,
          minStockAlert: data.minStockAlert,
          status: data.status,
          published: data.published,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to create product record');
      }

      if (initialMovement && initialMovement.quantity > 0) {
        await tx.insert(inventoryMovements).values({
          productId: inserted.id,
          movementType: 'initial_count',
          quantityDelta: initialMovement.quantity,
          previousStock: 0,
          resultingStock: initialMovement.quantity,
          reason: initialMovement.reason,
          referenceType: 'product_creation',
          referenceId: inserted.id,
          createdByUserId: initialMovement.createdByUserId,
        });
      }

      return mapProductRowToRecord(inserted);
    });
  }

  async update(id: string, data: UpdateProductPersistenceData): Promise<ProductRecord | null> {
    const [updated] = await this.database
      .update(products)
      .set({
        sku: data.sku,
        name: data.name,
        description: data.description,
        categoryCode: data.categoryCode,
        presentation: data.presentation,
        imageUrl: data.imageUrl,
        currency: data.currency,
        priceNetMinor: data.priceNetMinor,
        vatRateBps: data.vatRateBps,
        priceVatMinor: data.priceVatMinor,
        priceGrossMinor: data.priceGrossMinor,
        minStockAlert: data.minStockAlert,
        status: data.status,
        published: data.published,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id))
      .returning();

    return updated ? mapProductRowToRecord(updated) : null;
  }
}

export interface InMemoryCatalogStore {
  readonly products: Map<string, ProductRecord>;
  readonly movements: InventoryMovementRecord[];
}

export function createInMemoryCatalogStore(): InMemoryCatalogStore {
  return {
    products: new Map<string, ProductRecord>(),
    movements: [],
  };
}

export class InMemoryCatalogRepository implements CatalogRepository {
  readonly store: InMemoryCatalogStore;

  constructor(store: InMemoryCatalogStore = createInMemoryCatalogStore()) {
    this.store = store;
  }

  async list(filter?: ListProductsFilter): Promise<ProductRecord[]> {
    return applyInMemoryFilter([...this.store.products.values()], filter);
  }

  async findById(id: string): Promise<ProductRecord | null> {
    return this.store.products.get(id) ?? null;
  }

  async findBySku(sku: string): Promise<ProductRecord | null> {
    const normalized = sku.trim().toUpperCase();
    for (const item of this.store.products.values()) {
      if (item.sku === normalized) {
        return item;
      }
    }
    return null;
  }

  async create(
    data: CreateProductPersistenceData,
    initialMovement?: InitialStockMovementData,
  ): Promise<ProductRecord> {
    if (await this.findBySku(data.sku)) {
      throw new DuplicateSkuError(data.sku);
    }

    const now = new Date();
    const record: ProductRecord = {
      id: crypto.randomUUID(),
      sku: data.sku,
      name: data.name,
      description: data.description,
      categoryCode: data.categoryCode,
      presentation: data.presentation,
      imageUrl: data.imageUrl,
      currency: data.currency,
      priceNetMinor: data.priceNetMinor,
      vatRateBps: data.vatRateBps,
      priceVatMinor: data.priceVatMinor,
      priceGrossMinor: data.priceGrossMinor,
      lastUnitCostCrcMinor: 0n,
      avgUnitCostCrcMinor: 0n,
      stockQuantity: data.stockQuantity,
      minStockAlert: data.minStockAlert,
      status: data.status,
      published: data.published,
      createdAt: now,
      updatedAt: now,
    };

    this.store.products.set(record.id, record);

    if (initialMovement && initialMovement.quantity > 0) {
      this.store.movements.push({
        id: crypto.randomUUID(),
        productId: record.id,
        movementType: 'initial_count',
        quantityDelta: initialMovement.quantity,
        previousStock: 0,
        resultingStock: initialMovement.quantity,
        reason: initialMovement.reason,
        referenceType: 'product_creation',
        referenceId: record.id,
        createdByUserId: initialMovement.createdByUserId,
        createdAt: now,
      });
    }

    return record;
  }

  async update(id: string, data: UpdateProductPersistenceData): Promise<ProductRecord | null> {
    const existing = this.store.products.get(id);
    if (!existing) {
      return null;
    }

    const updated: ProductRecord = {
      ...existing,
      sku: data.sku,
      name: data.name,
      description: data.description,
      categoryCode: data.categoryCode,
      presentation: data.presentation,
      imageUrl: data.imageUrl,
      currency: data.currency,
      priceNetMinor: data.priceNetMinor,
      vatRateBps: data.vatRateBps,
      priceVatMinor: data.priceVatMinor,
      priceGrossMinor: data.priceGrossMinor,
      minStockAlert: data.minStockAlert,
      status: data.status,
      published: data.published,
      updatedAt: new Date(),
    };

    this.store.products.set(id, updated);
    return updated;
  }
}
