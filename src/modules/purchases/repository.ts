import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import { divideRoundHalfUp, type CurrencyCode, type MinorUnits } from '@/core/money';
import {
  createInMemoryCatalogStore,
  type InMemoryCatalogStore,
} from '@/modules/catalog/repository';
import { products } from '@/modules/catalog/schema';
import { inventoryMovements } from '@/modules/inventory/schema';
import { purchaseItems, purchases } from './schema';
import {
  DuplicateInvoiceError,
  PurchaseProductNotFoundError,
  type PurchaseItemRecord,
  type PurchaseRecord,
  type PurchaseSourceChannel,
  type PurchasesSummary,
} from './types';

export interface ResolvedPurchaseLinePersistence {
  readonly productId: string;
  readonly quantity: number;
  readonly finalUnitCostOriginalMinor: MinorUnits;
  readonly finalUnitCostCrcMinor: MinorUnits;
  readonly lineTotalOriginalMinor: MinorUnits;
  readonly lineTotalCrcMinor: MinorUnits;
}

export interface CreatePurchasePersistenceData {
  readonly purchaseDate: Date;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly totalPaidOriginalMinor: MinorUnits;
  readonly totalPaidCrcMinor: MinorUnits;
  readonly taxRateInformativeBps: number | null;
  readonly taxAmountInformativeMinor: MinorUnits | null;
  readonly sourceDocumentRef: string | null;
  readonly sourceChannel: PurchaseSourceChannel;
  readonly supplierId: string | null;
  readonly notes: string | null;
  readonly rawMetadata: unknown;
  readonly createdByUserId: string | null;
  readonly items: readonly ResolvedPurchaseLinePersistence[];
}

export interface PurchaseRepository {
  recordPurchase(data: CreatePurchasePersistenceData): Promise<PurchaseRecord>;
  /** true si ya existe una compra con ese número de factura (sin distinguir mayúsculas ni espacios extremos). */
  invoiceRefExists(ref: string): Promise<boolean>;
  listPurchases(limit?: number): Promise<PurchaseRecord[]>;
  getSummary(): Promise<PurchasesSummary>;
}

/**
 * Pure BigInt weighted average unit cost formula (zero float drift).
 */
export function calculateWeightedAverageCostCrc(params: {
  readonly previousStock: number;
  readonly previousAvgCostCrcMinor: MinorUnits;
  readonly incomingQuantity: number;
  readonly incomingUnitCostCrcMinor: MinorUnits;
}): MinorUnits {
  if (params.previousStock <= 0 || params.previousAvgCostCrcMinor <= 0n) {
    return params.incomingUnitCostCrcMinor;
  }

  const totalUnits = BigInt(params.previousStock + params.incomingQuantity);
  const numerator =
    BigInt(params.previousStock) * params.previousAvgCostCrcMinor +
    BigInt(params.incomingQuantity) * params.incomingUnitCostCrcMinor;

  return divideRoundHalfUp(numerator, totalUnits);
}

export function normalizeInvoiceRef(ref: string): string {
  return ref.trim().toUpperCase();
}

function isInvoiceRefViolation(error: unknown): boolean {
  const candidates = [error, (error as { cause?: unknown } | null)?.cause];
  return candidates.some((candidate) => {
    const info = candidate as { code?: string; constraint_name?: string; constraint?: string } | null;
    return (
      info?.code === '23505' &&
      (info.constraint_name ?? info.constraint ?? '') === 'uq_purchases_invoice_ref'
    );
  });
}

export class DrizzlePurchaseRepository implements PurchaseRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async invoiceRefExists(ref: string): Promise<boolean> {
    const rows = await this.database
      .select({ id: purchases.id })
      .from(purchases)
      .where(sql`upper(btrim(${purchases.sourceDocumentRef})) = ${normalizeInvoiceRef(ref)}`)
      .limit(1);
    return rows.length > 0;
  }

  async recordPurchase(data: CreatePurchasePersistenceData): Promise<PurchaseRecord> {
    try {
      return await this.recordPurchaseTransaction(data);
    } catch (error) {
      if (data.sourceDocumentRef && isInvoiceRefViolation(error)) {
        throw new DuplicateInvoiceError(data.sourceDocumentRef);
      }
      throw error;
    }
  }

  private async recordPurchaseTransaction(
    data: CreatePurchasePersistenceData,
  ): Promise<PurchaseRecord> {
    return this.database.transaction(async (tx) => {
      const [insertedPurchase] = await tx
        .insert(purchases)
        .values({
          purchaseDate: data.purchaseDate,
          currency: data.currency,
          exchangeRateUsed: data.exchangeRateUsed,
          totalPaidOriginalMinor: data.totalPaidOriginalMinor,
          totalPaidCrcMinor: data.totalPaidCrcMinor,
          taxRateInformativeBps: data.taxRateInformativeBps,
          taxAmountInformativeMinor: data.taxAmountInformativeMinor,
          sourceDocumentRef: data.sourceDocumentRef,
          sourceChannel: data.sourceChannel,
          supplierId: data.supplierId,
          notes: data.notes,
          rawMetadata: data.rawMetadata ?? null,
          createdByUserId: data.createdByUserId,
        })
        .returning();

      if (!insertedPurchase) {
        throw new Error('Failed to create purchase header');
      }

      const persistedItems: PurchaseItemRecord[] = [];
      const now = new Date();

      for (const line of data.items) {
        const [productRow] = await tx
          .select()
          .from(products)
          .where(eq(products.id, line.productId))
          .for('update')
          .limit(1);

        if (!productRow) {
          throw new PurchaseProductNotFoundError(line.productId);
        }

        const [insertedItem] = await tx
          .insert(purchaseItems)
          .values({
            purchaseId: insertedPurchase.id,
            productId: productRow.id,
            quantity: line.quantity,
            finalUnitCostOriginalMinor: line.finalUnitCostOriginalMinor,
            finalUnitCostCrcMinor: line.finalUnitCostCrcMinor,
            lineTotalOriginalMinor: line.lineTotalOriginalMinor,
            lineTotalCrcMinor: line.lineTotalCrcMinor,
          })
          .returning();

        if (!insertedItem) {
          throw new Error('Failed to create purchase item');
        }

        const previousStock = productRow.stockQuantity;
        const resultingStock = previousStock + line.quantity;
        const nextAvgCost = calculateWeightedAverageCostCrc({
          previousStock,
          previousAvgCostCrcMinor: productRow.avgUnitCostCrcMinor,
          incomingQuantity: line.quantity,
          incomingUnitCostCrcMinor: line.finalUnitCostCrcMinor,
        });

        await tx
          .update(products)
          .set({
            stockQuantity: resultingStock,
            lastUnitCostCrcMinor: line.finalUnitCostCrcMinor,
            avgUnitCostCrcMinor: nextAvgCost,
            updatedAt: now,
          })
          .where(eq(products.id, productRow.id));

        const movementReason = data.sourceDocumentRef
          ? `Compra registrada (Ref: ${data.sourceDocumentRef})`
          : 'Compra registrada en consola';

        await tx.insert(inventoryMovements).values({
          productId: productRow.id,
          movementType: 'purchase_in',
          quantityDelta: line.quantity,
          previousStock,
          resultingStock,
          reason: movementReason,
          referenceType: 'purchase',
          referenceId: insertedPurchase.id,
          createdByUserId: data.createdByUserId,
          createdAt: now,
        });

        persistedItems.push({
          id: insertedItem.id,
          purchaseId: insertedPurchase.id,
          productId: productRow.id,
          productSku: productRow.sku,
          productName: productRow.name,
          quantity: insertedItem.quantity,
          finalUnitCostOriginalMinor: insertedItem.finalUnitCostOriginalMinor,
          finalUnitCostCrcMinor: insertedItem.finalUnitCostCrcMinor,
          lineTotalOriginalMinor: insertedItem.lineTotalOriginalMinor,
          lineTotalCrcMinor: insertedItem.lineTotalCrcMinor,
        });
      }

      return {
        id: insertedPurchase.id,
        purchaseDate: insertedPurchase.purchaseDate,
        currency: insertedPurchase.currency as CurrencyCode,
        exchangeRateUsed: insertedPurchase.exchangeRateUsed,
        totalPaidOriginalMinor: insertedPurchase.totalPaidOriginalMinor,
        totalPaidCrcMinor: insertedPurchase.totalPaidCrcMinor,
        taxRateInformativeBps: insertedPurchase.taxRateInformativeBps,
        taxAmountInformativeMinor: insertedPurchase.taxAmountInformativeMinor,
        sourceDocumentRef: insertedPurchase.sourceDocumentRef,
        sourceChannel: insertedPurchase.sourceChannel as PurchaseSourceChannel,
        supplierId: insertedPurchase.supplierId,
        notes: insertedPurchase.notes,
        rawMetadata: insertedPurchase.rawMetadata,
        createdByUserId: insertedPurchase.createdByUserId,
        createdAt: insertedPurchase.createdAt,
        items: persistedItems,
      };
    });
  }

  async listPurchases(limit: number = 50): Promise<PurchaseRecord[]> {
    const headerRows = await this.database
      .select()
      .from(purchases)
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt))
      .limit(limit);

    if (headerRows.length === 0) {
      return [];
    }

    const purchaseIds = headerRows.map((row) => row.id);
    const itemRows = await this.database
      .select({
        item: purchaseItems,
        sku: products.sku,
        name: products.name,
      })
      .from(purchaseItems)
      .innerJoin(products, eq(purchaseItems.productId, products.id))
      .where(inArray(purchaseItems.purchaseId, purchaseIds));

    const itemsByPurchase = new Map<string, PurchaseItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsByPurchase.get(row.item.purchaseId) ?? [];
      list.push({
        id: row.item.id,
        purchaseId: row.item.purchaseId,
        productId: row.item.productId,
        productSku: row.sku,
        productName: row.name,
        quantity: row.item.quantity,
        finalUnitCostOriginalMinor: row.item.finalUnitCostOriginalMinor,
        finalUnitCostCrcMinor: row.item.finalUnitCostCrcMinor,
        lineTotalOriginalMinor: row.item.lineTotalOriginalMinor,
        lineTotalCrcMinor: row.item.lineTotalCrcMinor,
      });
      itemsByPurchase.set(row.item.purchaseId, list);
    }

    return headerRows.map((row) => ({
      id: row.id,
      purchaseDate: row.purchaseDate,
      currency: row.currency as CurrencyCode,
      exchangeRateUsed: row.exchangeRateUsed,
      totalPaidOriginalMinor: row.totalPaidOriginalMinor,
      totalPaidCrcMinor: row.totalPaidCrcMinor,
      taxRateInformativeBps: row.taxRateInformativeBps,
      taxAmountInformativeMinor: row.taxAmountInformativeMinor,
      sourceDocumentRef: row.sourceDocumentRef,
      sourceChannel: row.sourceChannel as PurchaseSourceChannel,
      supplierId: row.supplierId,
      notes: row.notes,
      rawMetadata: row.rawMetadata,
      createdByUserId: row.createdByUserId,
      createdAt: row.createdAt,
      items: itemsByPurchase.get(row.id) ?? [],
    }));
  }

  async getSummary(): Promise<PurchasesSummary> {
    const [headerRows, itemRows] = await Promise.all([
      this.database
        .select({ totalPaidCrcMinor: purchases.totalPaidCrcMinor })
        .from(purchases),
      this.database.select({ quantity: purchaseItems.quantity }).from(purchaseItems),
    ]);

    let totalInvestedCrcMinor = 0n;
    for (const row of headerRows) {
      totalInvestedCrcMinor += row.totalPaidCrcMinor;
    }

    let totalUnitsPurchased = 0;
    for (const row of itemRows) {
      totalUnitsPurchased += row.quantity;
    }

    return {
      totalPurchases: headerRows.length,
      totalUnitsPurchased,
      totalInvestedCrcMinor,
    };
  }
}

export class InMemoryPurchaseRepository implements PurchaseRepository {
  readonly records: PurchaseRecord[] = [];

  constructor(private readonly store: InMemoryCatalogStore = createInMemoryCatalogStore()) {}

  async invoiceRefExists(ref: string): Promise<boolean> {
    const wanted = normalizeInvoiceRef(ref);
    return this.records.some(
      (record) => record.sourceDocumentRef !== null && normalizeInvoiceRef(record.sourceDocumentRef) === wanted,
    );
  }

  async recordPurchase(data: CreatePurchasePersistenceData): Promise<PurchaseRecord> {
    if (data.sourceDocumentRef && (await this.invoiceRefExists(data.sourceDocumentRef))) {
      throw new DuplicateInvoiceError(data.sourceDocumentRef);
    }
    const now = new Date();
    const purchaseId = crypto.randomUUID();
    const persistedItems: PurchaseItemRecord[] = [];

    // Validate all product IDs upfront for atomic behavior
    for (const line of data.items) {
      if (!this.store.products.has(line.productId)) {
        throw new PurchaseProductNotFoundError(line.productId);
      }
    }

    for (const line of data.items) {
      const existing = this.store.products.get(line.productId);
      if (!existing) {
        throw new PurchaseProductNotFoundError(line.productId);
      }

      const previousStock = existing.stockQuantity;
      const resultingStock = previousStock + line.quantity;
      const nextAvgCost = calculateWeightedAverageCostCrc({
        previousStock,
        previousAvgCostCrcMinor: existing.avgUnitCostCrcMinor,
        incomingQuantity: line.quantity,
        incomingUnitCostCrcMinor: line.finalUnitCostCrcMinor,
      });

      this.store.products.set(existing.id, {
        ...existing,
        stockQuantity: resultingStock,
        lastUnitCostCrcMinor: line.finalUnitCostCrcMinor,
        avgUnitCostCrcMinor: nextAvgCost,
        updatedAt: now,
      });

      this.store.movements.push({
        id: crypto.randomUUID(),
        productId: existing.id,
        movementType: 'purchase_in',
        quantityDelta: line.quantity,
        previousStock,
        resultingStock,
        reason: data.sourceDocumentRef
          ? `Compra registrada (Ref: ${data.sourceDocumentRef})`
          : 'Compra registrada en consola',
        referenceType: 'purchase',
        referenceId: purchaseId,
        createdByUserId: data.createdByUserId,
        createdAt: now,
      });

      persistedItems.push({
        id: crypto.randomUUID(),
        purchaseId,
        productId: existing.id,
        productSku: existing.sku,
        productName: existing.name,
        quantity: line.quantity,
        finalUnitCostOriginalMinor: line.finalUnitCostOriginalMinor,
        finalUnitCostCrcMinor: line.finalUnitCostCrcMinor,
        lineTotalOriginalMinor: line.lineTotalOriginalMinor,
        lineTotalCrcMinor: line.lineTotalCrcMinor,
      });
    }

    const record: PurchaseRecord = {
      id: purchaseId,
      purchaseDate: data.purchaseDate,
      currency: data.currency,
      exchangeRateUsed: data.exchangeRateUsed,
      totalPaidOriginalMinor: data.totalPaidOriginalMinor,
      totalPaidCrcMinor: data.totalPaidCrcMinor,
      taxRateInformativeBps: data.taxRateInformativeBps,
      taxAmountInformativeMinor: data.taxAmountInformativeMinor,
      sourceDocumentRef: data.sourceDocumentRef,
      sourceChannel: data.sourceChannel,
      supplierId: data.supplierId,
      notes: data.notes,
      rawMetadata: data.rawMetadata ?? null,
      createdByUserId: data.createdByUserId,
      createdAt: now,
      items: persistedItems,
    };

    this.records.push(record);
    return record;
  }

  async listPurchases(limit: number = 50): Promise<PurchaseRecord[]> {
    return [...this.records]
      .sort((a, b) => b.purchaseDate.getTime() - a.purchaseDate.getTime())
      .slice(0, limit);
  }

  async getSummary(): Promise<PurchasesSummary> {
    let totalInvestedCrcMinor = 0n;
    let totalUnitsPurchased = 0;

    for (const purchase of this.records) {
      totalInvestedCrcMinor += purchase.totalPaidCrcMinor;
      for (const item of purchase.items) {
        totalUnitsPurchased += item.quantity;
      }
    }

    return {
      totalPurchases: this.records.length,
      totalUnitsPurchased,
      totalInvestedCrcMinor,
    };
  }
}
