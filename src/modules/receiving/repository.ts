import { asc, desc, eq, inArray } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import { products } from '@/modules/catalog/schema';
import type { InMemoryCatalogStore } from '@/modules/catalog/repository';
import { purchaseItems } from '@/modules/purchases/schema';
import type { InMemoryPurchaseRepository } from '@/modules/purchases/repository';
import {
  receivingCountLines,
  receivingCounts,
  type ReceivingCountLineRow,
  type ReceivingCountRow,
} from './schema';
import {
  classifyDiscrepancy,
  type ReceivingCountLineView,
  type ReceivingCountStatus,
  type ReceivingCountSummary,
  type ReceivingCountView,
  type ReceivingLineResolution,
} from './types';

export interface ExpectedPurchaseProduct {
  readonly productId: string;
  readonly productName: string;
  readonly productSku: string;
  readonly productBarcode: string | null;
  readonly expectedQty: number;
}

export interface CreateReceivingCountPersistence {
  readonly title: string;
  readonly purchaseIds: readonly string[];
  readonly notes: string | null;
  readonly createdByUserId: string | null;
  readonly lines: readonly {
    readonly productId: string | null;
    readonly barcodeScanned: string | null;
    readonly productNameSnapshot: string;
    readonly productSkuSnapshot: string | null;
    readonly expectedQty: number;
    readonly receivedQty: number;
    readonly resolution: ReceivingLineResolution;
  }[];
}

export interface ReceivingRepository {
  getExpectedProductsForPurchases(purchaseIds: readonly string[]): Promise<ExpectedPurchaseProduct[]>;
  createCount(data: CreateReceivingCountPersistence): Promise<ReceivingCountView>;
  getCount(countId: string): Promise<ReceivingCountView | null>;
  listCounts(limit?: number): Promise<ReceivingCountView[]>;
  addLine(
    countId: string,
    line: CreateReceivingCountPersistence['lines'][number],
  ): Promise<ReceivingCountLineView>;
  updateLine(
    lineId: string,
    patch: {
      readonly receivedQty?: number;
      readonly resolution?: ReceivingLineResolution;
      readonly resolutionNotes?: string | null;
    },
  ): Promise<ReceivingCountLineView | null>;
  setCountStatus(
    countId: string,
    status: ReceivingCountStatus,
    summary?: ReceivingCountSummary,
  ): Promise<void>;
}

function toLineView(
  row: ReceivingCountLineRow,
  productBarcode: string | null,
): ReceivingCountLineView {
  const delta = row.receivedQty - row.expectedQty;
  return {
    id: row.id,
    countId: row.countId,
    productId: row.productId,
    barcodeScanned: row.barcodeScanned,
    productNameSnapshot: row.productNameSnapshot,
    productSkuSnapshot: row.productSkuSnapshot,
    productBarcode,
    expectedQty: row.expectedQty,
    receivedQty: row.receivedQty,
    delta,
    kind: classifyDiscrepancy(row.expectedQty, row.receivedQty),
    resolution: row.resolution as ReceivingLineResolution,
    resolutionNotes: row.resolutionNotes,
    updatedAt: row.updatedAt,
  };
}

function toCountView(
  row: ReceivingCountRow,
  lines: ReceivingCountLineView[],
): ReceivingCountView {
  return {
    id: row.id,
    title: row.title,
    status: row.status as ReceivingCountStatus,
    purchaseIds: (row.purchaseIds as string[]) ?? [],
    notes: row.notes,
    summary: (row.summary as ReceivingCountSummary | null) ?? null,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    closedAt: row.closedAt,
    lines,
  };
}

export class DrizzleReceivingRepository implements ReceivingRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async getExpectedProductsForPurchases(
    purchaseIds: readonly string[],
  ): Promise<ExpectedPurchaseProduct[]> {
    if (purchaseIds.length === 0) return [];
    const rows = await this.database
      .select({
        productId: purchaseItems.productId,
        quantity: purchaseItems.quantity,
        productName: products.name,
        productSku: products.sku,
        productBarcode: products.barcode,
      })
      .from(purchaseItems)
      .innerJoin(products, eq(purchaseItems.productId, products.id))
      .where(inArray(purchaseItems.purchaseId, [...purchaseIds]));

    const grouped = new Map<string, ExpectedPurchaseProduct>();
    for (const row of rows) {
      const existing = grouped.get(row.productId);
      if (existing) {
        grouped.set(row.productId, {
          ...existing,
          expectedQty: existing.expectedQty + row.quantity,
        });
      } else {
        grouped.set(row.productId, {
          productId: row.productId,
          productName: row.productName,
          productSku: row.productSku,
          productBarcode: row.productBarcode,
          expectedQty: row.quantity,
        });
      }
    }

    return [...grouped.values()].sort((a, b) => a.productName.localeCompare(b.productName, 'es'));
  }

  async createCount(data: CreateReceivingCountPersistence): Promise<ReceivingCountView> {
    const countId = await this.database.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(receivingCounts)
        .values({
          title: data.title,
          purchaseIds: [...data.purchaseIds],
          notes: data.notes,
          createdByUserId: data.createdByUserId,
        })
        .returning({ id: receivingCounts.id });

      if (!inserted) throw new Error('No se pudo crear la conciliación física.');

      if (data.lines.length > 0) {
        await tx.insert(receivingCountLines).values(
          data.lines.map((line) => ({
            countId: inserted.id,
            productId: line.productId,
            barcodeScanned: line.barcodeScanned,
            productNameSnapshot: line.productNameSnapshot,
            productSkuSnapshot: line.productSkuSnapshot,
            expectedQty: line.expectedQty,
            receivedQty: line.receivedQty,
            resolution: line.resolution,
          })),
        );
      }

      return inserted.id;
    });

    const created = await this.getCount(countId);
    if (!created) throw new Error('No se pudo leer la conciliación creada.');
    return created;
  }

  private async hydrate(rows: ReceivingCountRow[]): Promise<ReceivingCountView[]> {
    if (rows.length === 0) return [];
    const countIds = rows.map((row) => row.id);
    const lineRows = await this.database
      .select({
        line: receivingCountLines,
        productBarcode: products.barcode,
      })
      .from(receivingCountLines)
      .leftJoin(products, eq(receivingCountLines.productId, products.id))
      .where(inArray(receivingCountLines.countId, countIds))
      .orderBy(asc(receivingCountLines.productNameSnapshot));

    const linesByCount = new Map<string, ReceivingCountLineView[]>();
    for (const row of lineRows) {
      const list = linesByCount.get(row.line.countId) ?? [];
      list.push(toLineView(row.line, row.productBarcode ?? null));
      linesByCount.set(row.line.countId, list);
    }

    return rows.map((row) => toCountView(row, linesByCount.get(row.id) ?? []));
  }

  async getCount(countId: string): Promise<ReceivingCountView | null> {
    const rows = await this.database
      .select()
      .from(receivingCounts)
      .where(eq(receivingCounts.id, countId))
      .limit(1);
    const [view] = await this.hydrate(rows);
    return view ?? null;
  }

  async listCounts(limit: number = 25): Promise<ReceivingCountView[]> {
    const rows = await this.database
      .select()
      .from(receivingCounts)
      .orderBy(desc(receivingCounts.createdAt))
      .limit(limit);
    return this.hydrate(rows);
  }

  async addLine(
    countId: string,
    line: CreateReceivingCountPersistence['lines'][number],
  ): Promise<ReceivingCountLineView> {
    const [inserted] = await this.database
      .insert(receivingCountLines)
      .values({
        countId,
        productId: line.productId,
        barcodeScanned: line.barcodeScanned,
        productNameSnapshot: line.productNameSnapshot,
        productSkuSnapshot: line.productSkuSnapshot,
        expectedQty: line.expectedQty,
        receivedQty: line.receivedQty,
        resolution: line.resolution,
      })
      .returning();

    if (!inserted) throw new Error('No se pudo agregar la línea al conteo.');

    let productBarcode: string | null = null;
    if (inserted.productId) {
      const [prod] = await this.database
        .select({ barcode: products.barcode })
        .from(products)
        .where(eq(products.id, inserted.productId))
        .limit(1);
      productBarcode = prod?.barcode ?? null;
    }

    return toLineView(inserted, productBarcode);
  }

  async updateLine(
    lineId: string,
    patch: {
      readonly receivedQty?: number;
      readonly resolution?: ReceivingLineResolution;
      readonly resolutionNotes?: string | null;
    },
  ): Promise<ReceivingCountLineView | null> {
    const [updated] = await this.database
      .update(receivingCountLines)
      .set({
        ...(patch.receivedQty !== undefined ? { receivedQty: patch.receivedQty } : {}),
        ...(patch.resolution !== undefined ? { resolution: patch.resolution } : {}),
        ...(patch.resolutionNotes !== undefined ? { resolutionNotes: patch.resolutionNotes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(receivingCountLines.id, lineId))
      .returning();

    if (!updated) return null;

    let productBarcode: string | null = null;
    if (updated.productId) {
      const [prod] = await this.database
        .select({ barcode: products.barcode })
        .from(products)
        .where(eq(products.id, updated.productId))
        .limit(1);
      productBarcode = prod?.barcode ?? null;
    }

    return toLineView(updated, productBarcode);
  }

  async setCountStatus(
    countId: string,
    status: ReceivingCountStatus,
    summary?: ReceivingCountSummary,
  ): Promise<void> {
    await this.database
      .update(receivingCounts)
      .set({
        status,
        ...(summary ? { summary } : {}),
        ...(status === 'closed' ? { closedAt: new Date() } : {}),
      })
      .where(eq(receivingCounts.id, countId));
  }
}

// ---------------------------------------------------------------------------
// Repositorio en memoria para pruebas unitarias BDD
// ---------------------------------------------------------------------------

export class InMemoryReceivingRepository implements ReceivingRepository {
  readonly counts = new Map<string, ReceivingCountView>();

  constructor(
    private readonly deps: {
      readonly store: InMemoryCatalogStore;
      readonly purchases: InMemoryPurchaseRepository;
    },
  ) {}

  async getExpectedProductsForPurchases(
    purchaseIds: readonly string[],
  ): Promise<ExpectedPurchaseProduct[]> {
    const wanted = new Set(purchaseIds);
    const grouped = new Map<string, ExpectedPurchaseProduct>();

    for (const purchase of this.deps.purchases.records) {
      if (!wanted.has(purchase.id)) continue;
      for (const item of purchase.items) {
        const prod = this.deps.store.products.get(item.productId);
        const existing = grouped.get(item.productId);
        if (existing) {
          grouped.set(item.productId, {
            ...existing,
            expectedQty: existing.expectedQty + item.quantity,
          });
        } else {
          grouped.set(item.productId, {
            productId: item.productId,
            productName: prod?.name ?? item.productName,
            productSku: prod?.sku ?? item.productSku,
            productBarcode: prod?.barcode ?? null,
            expectedQty: item.quantity,
          });
        }
      }
    }

    return [...grouped.values()].sort((a, b) => a.productName.localeCompare(b.productName, 'es'));
  }

  async createCount(data: CreateReceivingCountPersistence): Promise<ReceivingCountView> {
    const id = crypto.randomUUID();
    const now = new Date();
    const lines: ReceivingCountLineView[] = data.lines.map((line) => {
      const prod = line.productId ? this.deps.store.products.get(line.productId) : null;
      return {
        id: crypto.randomUUID(),
        countId: id,
        productId: line.productId,
        barcodeScanned: line.barcodeScanned,
        productNameSnapshot: line.productNameSnapshot,
        productSkuSnapshot: line.productSkuSnapshot,
        productBarcode: prod?.barcode ?? null,
        expectedQty: line.expectedQty,
        receivedQty: line.receivedQty,
        delta: line.receivedQty - line.expectedQty,
        kind: classifyDiscrepancy(line.expectedQty, line.receivedQty),
        resolution: line.resolution,
        resolutionNotes: null,
        updatedAt: now,
      };
    });

    const view: ReceivingCountView = {
      id,
      title: data.title,
      status: 'open',
      purchaseIds: [...data.purchaseIds],
      notes: data.notes,
      summary: null,
      createdByUserId: data.createdByUserId,
      createdAt: now,
      closedAt: null,
      lines,
    };

    this.counts.set(id, view);
    return view;
  }

  async getCount(countId: string): Promise<ReceivingCountView | null> {
    return this.counts.get(countId) ?? null;
  }

  async listCounts(limit: number = 25): Promise<ReceivingCountView[]> {
    return [...this.counts.values()]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async addLine(
    countId: string,
    line: CreateReceivingCountPersistence['lines'][number],
  ): Promise<ReceivingCountLineView> {
    const count = this.counts.get(countId);
    if (!count) throw new Error('Conteo no encontrado');
    const prod = line.productId ? this.deps.store.products.get(line.productId) : null;
    const created: ReceivingCountLineView = {
      id: crypto.randomUUID(),
      countId,
      productId: line.productId,
      barcodeScanned: line.barcodeScanned,
      productNameSnapshot: line.productNameSnapshot,
      productSkuSnapshot: line.productSkuSnapshot,
      productBarcode: prod?.barcode ?? null,
      expectedQty: line.expectedQty,
      receivedQty: line.receivedQty,
      delta: line.receivedQty - line.expectedQty,
      kind: classifyDiscrepancy(line.expectedQty, line.receivedQty),
      resolution: line.resolution,
      resolutionNotes: null,
      updatedAt: new Date(),
    };
    this.counts.set(countId, { ...count, lines: [...count.lines, created] });
    return created;
  }

  async updateLine(
    lineId: string,
    patch: {
      readonly receivedQty?: number;
      readonly resolution?: ReceivingLineResolution;
      readonly resolutionNotes?: string | null;
    },
  ): Promise<ReceivingCountLineView | null> {
    for (const [countId, count] of this.counts.entries()) {
      const target = count.lines.find((l) => l.id === lineId);
      if (!target) continue;
      const receivedQty = patch.receivedQty ?? target.receivedQty;
      const updated: ReceivingCountLineView = {
        ...target,
        receivedQty,
        delta: receivedQty - target.expectedQty,
        kind: classifyDiscrepancy(target.expectedQty, receivedQty),
        resolution: patch.resolution ?? target.resolution,
        resolutionNotes:
          patch.resolutionNotes !== undefined ? patch.resolutionNotes : target.resolutionNotes,
        updatedAt: new Date(),
      };
      this.counts.set(countId, {
        ...count,
        lines: count.lines.map((l) => (l.id === lineId ? updated : l)),
      });
      return updated;
    }
    return null;
  }

  async setCountStatus(
    countId: string,
    status: ReceivingCountStatus,
    summary?: ReceivingCountSummary,
  ): Promise<void> {
    const count = this.counts.get(countId);
    if (!count) return;
    this.counts.set(countId, {
      ...count,
      status,
      summary: summary ?? count.summary,
      closedAt: status === 'closed' ? new Date() : count.closedAt,
    });
  }
}
