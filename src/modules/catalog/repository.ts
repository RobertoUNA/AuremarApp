import { and, asc, eq, gte } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import type { CurrencyCode, MinorUnits } from '@/core/money';
import { inventoryMovements } from '@/modules/inventory/schema';
import type { InventoryMovementRecord } from '@/modules/inventory/types';
import {
  catalogTaxonomies,
  products,
  type CatalogTaxonomyRow,
  type ProductRow,
} from './schema';
import {
  DuplicateBarcodeError,
  DuplicateSkuError,
  DuplicateTaxonomyCodeError,
  ProductInUseError,
  type CatalogTaxonomyRecord,
  type ListProductsFilter,
  type ProductRecord,
  type ProductStatus,
  type SeedTaxonomyInput,
  type TaxonomyGroupKey,
} from './types';

export interface CreateProductPersistenceData {
  readonly sku: string;
  readonly name: string;
  readonly barcode: string | null;
  readonly brand: string | null;
  readonly description: string | null;
  readonly categoryCode: string;
  readonly productTypeCode: string | null;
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
  readonly barcode: string | null;
  readonly brand: string | null;
  readonly description: string | null;
  readonly categoryCode: string;
  readonly productTypeCode: string | null;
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

export interface CreateTaxonomyPersistenceData {
  readonly groupKey: TaxonomyGroupKey;
  readonly code: string;
  readonly label: string;
  readonly description: string | null;
  readonly sortOrder: number;
}

export interface CatalogRepository {
  list(filter?: ListProductsFilter): Promise<ProductRecord[]>;
  findById(id: string): Promise<ProductRecord | null>;
  findBySku(sku: string): Promise<ProductRecord | null>;
  findByBarcode(barcode: string): Promise<ProductRecord | null>;
  create(
    data: CreateProductPersistenceData,
    initialMovement?: InitialStockMovementData,
  ): Promise<ProductRecord>;
  update(id: string, data: UpdateProductPersistenceData): Promise<ProductRecord | null>;
  delete(id: string): Promise<boolean>;

  listTaxonomies(
    groupKey?: TaxonomyGroupKey,
    options?: { activeOnly?: boolean },
  ): Promise<CatalogTaxonomyRecord[]>;
  findTaxonomyByCode(
    groupKey: TaxonomyGroupKey,
    code: string,
  ): Promise<CatalogTaxonomyRecord | null>;
  createTaxonomy(data: CreateTaxonomyPersistenceData): Promise<CatalogTaxonomyRecord>;
  ensureSeedTaxonomies(seeds: readonly SeedTaxonomyInput[]): Promise<void>;
  setTaxonomyActive(id: string, active: boolean): Promise<CatalogTaxonomyRecord | null>;
}

export function mapProductRowToRecord(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    barcode: row.barcode,
    brand: row.brand,
    description: row.description,
    categoryCode: row.categoryCode,
    productTypeCode: row.productTypeCode,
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

function mapTaxonomyRowToRecord(row: CatalogTaxonomyRow): CatalogTaxonomyRecord {
  return {
    id: row.id,
    groupKey: row.groupKey as TaxonomyGroupKey,
    code: row.code,
    label: row.label,
    description: row.description,
    active: row.active,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

function applyInMemoryFilter(
  records: readonly ProductRecord[],
  filter?: ListProductsFilter,
): ProductRecord[] {
  const searchTerm = filter?.search?.trim().toLowerCase() ?? '';
  const category = filter?.categoryCode?.trim().toUpperCase();
  const productType = filter?.productTypeCode?.trim().toUpperCase();

  return records
    .filter((item) => {
      if (filter?.status && item.status !== filter.status) return false;
      if (filter?.publishedOnly && !item.published) return false;
      if (filter?.inStockOnly && item.stockQuantity <= 0) return false;
      if (category && item.categoryCode !== category) return false;
      if (productType && item.productTypeCode !== productType) return false;
      if (searchTerm) {
        const haystack = [
          item.name,
          item.brand ?? '',
          item.sku,
          item.barcode ?? '',
          item.categoryCode,
          item.productTypeCode ?? '',
          item.presentation ?? '',
        ]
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
    if (filter?.productTypeCode) {
      conditions.push(eq(products.productTypeCode, filter.productTypeCode.trim().toUpperCase()));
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

  async findByBarcode(barcode: string): Promise<ProductRecord | null> {
    const [row] = await this.database
      .select()
      .from(products)
      .where(eq(products.barcode, barcode.trim()))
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
          barcode: data.barcode,
          brand: data.brand,
          description: data.description,
          categoryCode: data.categoryCode,
          productTypeCode: data.productTypeCode,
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
        barcode: data.barcode,
        brand: data.brand,
        description: data.description,
        categoryCode: data.categoryCode,
        productTypeCode: data.productTypeCode,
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

  async delete(id: string): Promise<boolean> {
    try {
      const deleted = await this.database
        .delete(products)
        .where(eq(products.id, id))
        .returning({ id: products.id });
      return deleted.length > 0;
    } catch (error) {
      const cause = (error as { code?: string; cause?: { code?: string } } | null);
      if (cause?.code === '23503' || cause?.cause?.code === '23503') {
        throw new ProductInUseError();
      }
      throw error;
    }
  }

  async listTaxonomies(
    groupKey?: TaxonomyGroupKey,
    options?: { activeOnly?: boolean },
  ): Promise<CatalogTaxonomyRecord[]> {
    const conditions = [];
    if (groupKey) {
      conditions.push(eq(catalogTaxonomies.groupKey, groupKey));
    }
    if (options?.activeOnly) {
      conditions.push(eq(catalogTaxonomies.active, true));
    }

    const rows = await this.database
      .select()
      .from(catalogTaxonomies)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(catalogTaxonomies.sortOrder), asc(catalogTaxonomies.label));

    return rows.map(mapTaxonomyRowToRecord);
  }

  async findTaxonomyByCode(
    groupKey: TaxonomyGroupKey,
    code: string,
  ): Promise<CatalogTaxonomyRecord | null> {
    const [row] = await this.database
      .select()
      .from(catalogTaxonomies)
      .where(
        and(
          eq(catalogTaxonomies.groupKey, groupKey),
          eq(catalogTaxonomies.code, code.trim().toUpperCase()),
        ),
      )
      .limit(1);

    return row ? mapTaxonomyRowToRecord(row) : null;
  }

  async createTaxonomy(data: CreateTaxonomyPersistenceData): Promise<CatalogTaxonomyRecord> {
    const [inserted] = await this.database
      .insert(catalogTaxonomies)
      .values({
        groupKey: data.groupKey,
        code: data.code,
        label: data.label,
        description: data.description,
        sortOrder: data.sortOrder,
        active: true,
      })
      .returning();

    if (!inserted) {
      throw new Error('Failed to create catalog taxonomy');
    }

    return mapTaxonomyRowToRecord(inserted);
  }

  async ensureSeedTaxonomies(seeds: readonly SeedTaxonomyInput[]): Promise<void> {
    if (seeds.length === 0) return;

    await this.database
      .insert(catalogTaxonomies)
      .values(
        seeds.map((seed, index) => ({
          groupKey: seed.groupKey,
          code: seed.code.trim().toUpperCase(),
          label: seed.label.trim(),
          description: seed.description ?? null,
          sortOrder: seed.sortOrder ?? index,
          active: true,
        })),
      )
      .onConflictDoNothing({
        target: [catalogTaxonomies.groupKey, catalogTaxonomies.code],
      });
  }

  async setTaxonomyActive(id: string, active: boolean): Promise<CatalogTaxonomyRecord | null> {
    const [updated] = await this.database
      .update(catalogTaxonomies)
      .set({ active })
      .where(eq(catalogTaxonomies.id, id))
      .returning();

    return updated ? mapTaxonomyRowToRecord(updated) : null;
  }
}

export interface InMemoryCatalogStore {
  readonly products: Map<string, ProductRecord>;
  readonly movements: InventoryMovementRecord[];
  readonly taxonomies: Map<string, CatalogTaxonomyRecord>;
}

export function createInMemoryCatalogStore(): InMemoryCatalogStore {
  return {
    products: new Map<string, ProductRecord>(),
    movements: [],
    taxonomies: new Map<string, CatalogTaxonomyRecord>(),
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

  async findByBarcode(barcode: string): Promise<ProductRecord | null> {
    const normalized = barcode.trim();
    for (const item of this.store.products.values()) {
      if (item.barcode === normalized) {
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
    if (data.barcode && (await this.findByBarcode(data.barcode))) {
      throw new DuplicateBarcodeError(data.barcode);
    }

    const now = new Date();
    const record: ProductRecord = {
      id: crypto.randomUUID(),
      sku: data.sku,
      name: data.name,
      barcode: data.barcode,
      brand: data.brand,
      description: data.description,
      categoryCode: data.categoryCode,
      productTypeCode: data.productTypeCode,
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
      barcode: data.barcode,
      brand: data.brand,
      description: data.description,
      categoryCode: data.categoryCode,
      productTypeCode: data.productTypeCode,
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

  async delete(id: string): Promise<boolean> {
    const existing = this.store.products.get(id);
    if (!existing) return false;
    const hasMovements = this.store.movements.some((m) => m.productId === id);
    if (hasMovements) {
      throw new ProductInUseError(existing.name);
    }
    this.store.products.delete(id);
    return true;
  }

  async listTaxonomies(
    groupKey?: TaxonomyGroupKey,
    options?: { activeOnly?: boolean },
  ): Promise<CatalogTaxonomyRecord[]> {
    return [...this.store.taxonomies.values()]
      .filter((item) => {
        if (groupKey && item.groupKey !== groupKey) return false;
        if (options?.activeOnly && !item.active) return false;
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'es'));
  }

  async findTaxonomyByCode(
    groupKey: TaxonomyGroupKey,
    code: string,
  ): Promise<CatalogTaxonomyRecord | null> {
    const normalized = code.trim().toUpperCase();
    for (const item of this.store.taxonomies.values()) {
      if (item.groupKey === groupKey && item.code === normalized) {
        return item;
      }
    }
    return null;
  }

  async createTaxonomy(data: CreateTaxonomyPersistenceData): Promise<CatalogTaxonomyRecord> {
    if (await this.findTaxonomyByCode(data.groupKey, data.code)) {
      throw new DuplicateTaxonomyCodeError(data.groupKey, data.code);
    }

    const record: CatalogTaxonomyRecord = {
      id: crypto.randomUUID(),
      groupKey: data.groupKey,
      code: data.code,
      label: data.label,
      description: data.description,
      active: true,
      sortOrder: data.sortOrder,
      createdAt: new Date(),
    };
    this.store.taxonomies.set(record.id, record);
    return record;
  }

  async ensureSeedTaxonomies(seeds: readonly SeedTaxonomyInput[]): Promise<void> {
    for (let index = 0; index < seeds.length; index += 1) {
      const seed = seeds[index];
      if (!seed) continue;

      const normalizedCode = seed.code.trim().toUpperCase();
      const existing = await this.findTaxonomyByCode(seed.groupKey, normalizedCode);
      if (!existing) {
        await this.createTaxonomy({
          groupKey: seed.groupKey,
          code: normalizedCode,
          label: seed.label.trim(),
          description: seed.description ?? null,
          sortOrder: seed.sortOrder ?? index,
        });
      }
    }
  }

  async setTaxonomyActive(id: string, active: boolean): Promise<CatalogTaxonomyRecord | null> {
    const existing = this.store.taxonomies.get(id);
    if (!existing) return null;

    const updated: CatalogTaxonomyRecord = { ...existing, active };
    this.store.taxonomies.set(id, updated);
    return updated;
  }
}
