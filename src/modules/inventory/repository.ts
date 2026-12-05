import { desc, eq } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import {
  createInMemoryCatalogStore,
  mapProductRowToRecord,
  type InMemoryCatalogStore,
} from '@/modules/catalog/repository';
import { products } from '@/modules/catalog/schema';
import type { ProductRecord } from '@/modules/catalog/types';
import { inventoryMovements, type InventoryMovementRow } from './schema';
import {
  InsufficientStockError,
  InventoryProductNotFoundError,
  NoStockChangeError,
  type InventoryMovementRecord,
  type InventoryMovementType,
  type InventorySummary,
  type StockAdjustmentResult,
} from './types';

export interface ApplyStockAdjustmentParams {
  readonly productId: string;
  readonly movementType: InventoryMovementType;
  readonly computeDelta: (currentStock: number) => number;
  readonly reason: string;
  readonly referenceType?: string | null;
  readonly referenceId?: string | null;
  readonly createdByUserId?: string | null;
}

export interface InventoryRepository {
  applyStockAdjustment(params: ApplyStockAdjustmentParams): Promise<StockAdjustmentResult>;
  listMovementsByProduct(productId: string, limit?: number): Promise<InventoryMovementRecord[]>;
  getSummary(): Promise<InventorySummary>;
}

function mapMovementRowToRecord(row: InventoryMovementRow): InventoryMovementRecord {
  return {
    id: row.id,
    productId: row.productId,
    movementType: row.movementType as InventoryMovementType,
    quantityDelta: row.quantityDelta,
    previousStock: row.previousStock,
    resultingStock: row.resultingStock,
    reason: row.reason,
    referenceType: row.referenceType,
    referenceId: row.referenceId,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
  };
}

function computeSummaryFromProducts(items: readonly ProductRecord[]): InventorySummary {
  let activeProducts = 0;
  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of items) {
    if (item.status === 'active') {
      activeProducts += 1;
    }
    if (item.status !== 'archived') {
      totalUnits += item.stockQuantity;
      if (item.stockQuantity <= 0) {
        outOfStockCount += 1;
      } else if (item.stockQuantity <= item.minStockAlert) {
        lowStockCount += 1;
      }
    }
  }

  return {
    totalProducts: items.length,
    activeProducts,
    totalUnits,
    lowStockCount,
    outOfStockCount,
  };
}

export class DrizzleInventoryRepository implements InventoryRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async applyStockAdjustment(params: ApplyStockAdjustmentParams): Promise<StockAdjustmentResult> {
    return this.database.transaction(async (tx) => {
      const [currentRow] = await tx
        .select()
        .from(products)
        .where(eq(products.id, params.productId))
        .for('update')
        .limit(1);

      if (!currentRow) {
        throw new InventoryProductNotFoundError(params.productId);
      }

      const previousStock = currentRow.stockQuantity;
      const quantityDelta = params.computeDelta(previousStock);

      if (quantityDelta === 0) {
        throw new NoStockChangeError();
      }

      const resultingStock = previousStock + quantityDelta;
      if (resultingStock < 0) {
        throw new InsufficientStockError(
          currentRow.sku,
          previousStock,
          Math.abs(quantityDelta),
        );
      }

      const now = new Date();
      const [updatedRow] = await tx
        .update(products)
        .set({
          stockQuantity: resultingStock,
          updatedAt: now,
        })
        .where(eq(products.id, currentRow.id))
        .returning();

      const [movementRow] = await tx
        .insert(inventoryMovements)
        .values({
          productId: currentRow.id,
          movementType: params.movementType,
          quantityDelta,
          previousStock,
          resultingStock,
          reason: params.reason,
          referenceType: params.referenceType ?? null,
          referenceId: params.referenceId ?? null,
          createdByUserId: params.createdByUserId ?? null,
          createdAt: now,
        })
        .returning();

      if (!updatedRow || !movementRow) {
        throw new Error('Failed to persist inventory stock adjustment');
      }

      return {
        product: mapProductRowToRecord(updatedRow),
        movement: mapMovementRowToRecord(movementRow),
      };
    });
  }

  async listMovementsByProduct(
    productId: string,
    limit: number = 25,
  ): Promise<InventoryMovementRecord[]> {
    const rows = await this.database
      .select()
      .from(inventoryMovements)
      .where(eq(inventoryMovements.productId, productId))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(limit);

    return rows.map(mapMovementRowToRecord);
  }

  async getSummary(): Promise<InventorySummary> {
    const rows = await this.database.select().from(products);
    return computeSummaryFromProducts(rows.map(mapProductRowToRecord));
  }
}

export class InMemoryInventoryRepository implements InventoryRepository {
  constructor(private readonly store: InMemoryCatalogStore = createInMemoryCatalogStore()) {}

  async applyStockAdjustment(params: ApplyStockAdjustmentParams): Promise<StockAdjustmentResult> {
    const existing = this.store.products.get(params.productId);
    if (!existing) {
      throw new InventoryProductNotFoundError(params.productId);
    }

    const previousStock = existing.stockQuantity;
    const quantityDelta = params.computeDelta(previousStock);

    if (quantityDelta === 0) {
      throw new NoStockChangeError();
    }

    const resultingStock = previousStock + quantityDelta;
    if (resultingStock < 0) {
      throw new InsufficientStockError(existing.sku, previousStock, Math.abs(quantityDelta));
    }

    const now = new Date();
    const updatedProduct: ProductRecord = {
      ...existing,
      stockQuantity: resultingStock,
      updatedAt: now,
    };
    this.store.products.set(existing.id, updatedProduct);

    const movement: InventoryMovementRecord = {
      id: crypto.randomUUID(),
      productId: existing.id,
      movementType: params.movementType,
      quantityDelta,
      previousStock,
      resultingStock,
      reason: params.reason,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
      createdByUserId: params.createdByUserId ?? null,
      createdAt: now,
    };
    this.store.movements.push(movement);

    return {
      product: updatedProduct,
      movement,
    };
  }

  async listMovementsByProduct(
    productId: string,
    limit: number = 25,
  ): Promise<InventoryMovementRecord[]> {
    return this.store.movements
      .filter((item) => item.productId === productId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getSummary(): Promise<InventorySummary> {
    return computeSummaryFromProducts([...this.store.products.values()]);
  }
}
