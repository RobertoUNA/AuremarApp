import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { db, type DatabaseClient } from '@/core/db/client';
import type { CurrencyCode, MinorUnits } from '@/core/money';
import {
  createInMemoryCatalogStore,
  type InMemoryCatalogStore,
} from '@/modules/catalog/repository';
import { products } from '@/modules/catalog/schema';
import { inventoryMovements } from '@/modules/inventory/schema';
import { saleItems, sales } from './schema';
import {
  SaleInsufficientStockError,
  SaleProductNotFoundError,
  type DateRangeFilter,
  type PaymentMethod,
  type SaleChannel,
  type SaleItemRecord,
  type SaleRecord,
  type SalesSummary,
} from './types';

export interface ResolvedSaleLinePersistence {
  readonly productId: string;
  readonly quantity: number;
  readonly unitPriceGrossOriginalMinor: MinorUnits;
  readonly vatRateBps: number;
  readonly lineNetOriginalMinor: MinorUnits;
  readonly lineVatOriginalMinor: MinorUnits;
  readonly lineGrossOriginalMinor: MinorUnits;
  readonly lineGrossCrcMinor: MinorUnits;
}

export interface CreateSalePersistenceData {
  readonly saleDate: Date;
  readonly channel: SaleChannel;
  readonly paymentMethod: PaymentMethod;
  readonly paymentReference: string | null;
  readonly customerName: string | null;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly subtotalNetOriginalMinor: MinorUnits;
  readonly vatOriginalMinor: MinorUnits;
  readonly totalGrossOriginalMinor: MinorUnits;
  readonly subtotalNetCrcMinor: MinorUnits;
  readonly vatCrcMinor: MinorUnits;
  readonly totalGrossCrcMinor: MinorUnits;
  readonly notes: string | null;
  readonly createdByUserId: string | null;
  readonly items: readonly ResolvedSaleLinePersistence[];
}

export interface SaleRepository {
  recordSale(data: CreateSalePersistenceData): Promise<SaleRecord>;
  listSales(limit?: number): Promise<SaleRecord[]>;
  getSummary(range?: DateRangeFilter): Promise<SalesSummary>;
}

export class DrizzleSaleRepository implements SaleRepository {
  constructor(private readonly database: DatabaseClient = db) {}

  async recordSale(data: CreateSalePersistenceData): Promise<SaleRecord> {
    return this.database.transaction(async (tx) => {
      // Lock all referenced products and validate stock upfront
      const lockedProducts = new Map<
        string,
        {
          id: string;
          sku: string;
          name: string;
          stockQuantity: number;
          avgUnitCostCrcMinor: MinorUnits;
        }
      >();

      const requestedQtyByProduct = new Map<string, number>();
      for (const line of data.items) {
        requestedQtyByProduct.set(
          line.productId,
          (requestedQtyByProduct.get(line.productId) ?? 0) + line.quantity,
        );
      }

      for (const [productId, totalRequested] of requestedQtyByProduct.entries()) {
        const [productRow] = await tx
          .select()
          .from(products)
          .where(eq(products.id, productId))
          .for('update')
          .limit(1);

        if (!productRow) {
          throw new SaleProductNotFoundError(productId);
        }

        if (productRow.stockQuantity < totalRequested) {
          throw new SaleInsufficientStockError(
            productRow.sku,
            productRow.stockQuantity,
            totalRequested,
          );
        }

        lockedProducts.set(productRow.id, {
          id: productRow.id,
          sku: productRow.sku,
          name: productRow.name,
          stockQuantity: productRow.stockQuantity,
          avgUnitCostCrcMinor: productRow.avgUnitCostCrcMinor,
        });
      }

      let totalCogsCrcMinor = 0n;
      const lineCogsList = data.items.map((line) => {
        const product = lockedProducts.get(line.productId);
        if (!product) {
          throw new SaleProductNotFoundError(line.productId);
        }
        const unitCostCrcSnapshotMinor = product.avgUnitCostCrcMinor;
        const lineCogsCrcMinor = unitCostCrcSnapshotMinor * BigInt(line.quantity);
        totalCogsCrcMinor += lineCogsCrcMinor;
        return { unitCostCrcSnapshotMinor, lineCogsCrcMinor };
      });

      const [insertedSale] = await tx
        .insert(sales)
        .values({
          saleDate: data.saleDate,
          channel: data.channel,
          paymentMethod: data.paymentMethod,
          paymentReference: data.paymentReference,
          customerName: data.customerName,
          currency: data.currency,
          exchangeRateUsed: data.exchangeRateUsed,
          subtotalNetOriginalMinor: data.subtotalNetOriginalMinor,
          vatOriginalMinor: data.vatOriginalMinor,
          totalGrossOriginalMinor: data.totalGrossOriginalMinor,
          subtotalNetCrcMinor: data.subtotalNetCrcMinor,
          vatCrcMinor: data.vatCrcMinor,
          totalGrossCrcMinor: data.totalGrossCrcMinor,
          totalCogsCrcMinor,
          notes: data.notes,
          createdByUserId: data.createdByUserId,
        })
        .returning();

      if (!insertedSale) {
        throw new Error('Failed to create sale record');
      }

      const now = new Date();
      const persistedItems: SaleItemRecord[] = [];
      const runningStock = new Map<string, number>();
      for (const [id, prod] of lockedProducts.entries()) {
        runningStock.set(id, prod.stockQuantity);
      }

      for (let idx = 0; idx < data.items.length; idx += 1) {
        const line = data.items[idx];
        const cogs = lineCogsList[idx];
        if (!line || !cogs) continue;

        const prod = lockedProducts.get(line.productId);
        if (!prod) continue;

        const [insertedItem] = await tx
          .insert(saleItems)
          .values({
            saleId: insertedSale.id,
            productId: prod.id,
            quantity: line.quantity,
            unitPriceGrossOriginalMinor: line.unitPriceGrossOriginalMinor,
            vatRateBps: line.vatRateBps,
            lineNetOriginalMinor: line.lineNetOriginalMinor,
            lineVatOriginalMinor: line.lineVatOriginalMinor,
            lineGrossOriginalMinor: line.lineGrossOriginalMinor,
            lineGrossCrcMinor: line.lineGrossCrcMinor,
            unitCostCrcSnapshotMinor: cogs.unitCostCrcSnapshotMinor,
            lineCogsCrcMinor: cogs.lineCogsCrcMinor,
          })
          .returning();

        if (!insertedItem) {
          throw new Error('Failed to create sale item record');
        }

        const previousStock = runningStock.get(prod.id) ?? prod.stockQuantity;
        const resultingStock = previousStock - line.quantity;
        runningStock.set(prod.id, resultingStock);

        await tx
          .update(products)
          .set({
            stockQuantity: resultingStock,
            updatedAt: now,
          })
          .where(eq(products.id, prod.id));

        await tx.insert(inventoryMovements).values({
          productId: prod.id,
          movementType: 'sale_out',
          quantityDelta: -line.quantity,
          previousStock,
          resultingStock,
          reason: data.paymentReference
            ? `Venta registrada (${data.channel} · Ref: ${data.paymentReference})`
            : `Venta registrada (${data.channel})`,
          referenceType: 'sale',
          referenceId: insertedSale.id,
          createdByUserId: data.createdByUserId,
          createdAt: now,
        });

        persistedItems.push({
          id: insertedItem.id,
          saleId: insertedSale.id,
          productId: prod.id,
          productSku: prod.sku,
          productName: prod.name,
          quantity: insertedItem.quantity,
          unitPriceGrossOriginalMinor: insertedItem.unitPriceGrossOriginalMinor,
          vatRateBps: insertedItem.vatRateBps,
          lineNetOriginalMinor: insertedItem.lineNetOriginalMinor,
          lineVatOriginalMinor: insertedItem.lineVatOriginalMinor,
          lineGrossOriginalMinor: insertedItem.lineGrossOriginalMinor,
          lineGrossCrcMinor: insertedItem.lineGrossCrcMinor,
          unitCostCrcSnapshotMinor: insertedItem.unitCostCrcSnapshotMinor,
          lineCogsCrcMinor: insertedItem.lineCogsCrcMinor,
        });
      }

      return {
        id: insertedSale.id,
        saleDate: insertedSale.saleDate,
        channel: insertedSale.channel as SaleChannel,
        paymentMethod: insertedSale.paymentMethod as PaymentMethod,
        paymentReference: insertedSale.paymentReference,
        customerName: insertedSale.customerName,
        currency: insertedSale.currency as CurrencyCode,
        exchangeRateUsed: insertedSale.exchangeRateUsed,
        subtotalNetOriginalMinor: insertedSale.subtotalNetOriginalMinor,
        vatOriginalMinor: insertedSale.vatOriginalMinor,
        totalGrossOriginalMinor: insertedSale.totalGrossOriginalMinor,
        subtotalNetCrcMinor: insertedSale.subtotalNetCrcMinor,
        vatCrcMinor: insertedSale.vatCrcMinor,
        totalGrossCrcMinor: insertedSale.totalGrossCrcMinor,
        totalCogsCrcMinor: insertedSale.totalCogsCrcMinor,
        notes: insertedSale.notes,
        createdByUserId: insertedSale.createdByUserId,
        createdAt: insertedSale.createdAt,
        items: persistedItems,
      };
    });
  }

  async listSales(limit: number = 50): Promise<SaleRecord[]> {
    const headerRows = await this.database
      .select()
      .from(sales)
      .orderBy(desc(sales.saleDate), desc(sales.createdAt))
      .limit(limit);

    if (headerRows.length === 0) return [];

    const saleIds = headerRows.map((row) => row.id);
    const itemRows = await this.database
      .select({
        item: saleItems,
        sku: products.sku,
        name: products.name,
      })
      .from(saleItems)
      .innerJoin(products, eq(saleItems.productId, products.id))
      .where(inArray(saleItems.saleId, saleIds));

    const itemsBySale = new Map<string, SaleItemRecord[]>();
    for (const row of itemRows) {
      const list = itemsBySale.get(row.item.saleId) ?? [];
      list.push({
        id: row.item.id,
        saleId: row.item.saleId,
        productId: row.item.productId,
        productSku: row.sku,
        productName: row.name,
        quantity: row.item.quantity,
        unitPriceGrossOriginalMinor: row.item.unitPriceGrossOriginalMinor,
        vatRateBps: row.item.vatRateBps,
        lineNetOriginalMinor: row.item.lineNetOriginalMinor,
        lineVatOriginalMinor: row.item.lineVatOriginalMinor,
        lineGrossOriginalMinor: row.item.lineGrossOriginalMinor,
        lineGrossCrcMinor: row.item.lineGrossCrcMinor,
        unitCostCrcSnapshotMinor: row.item.unitCostCrcSnapshotMinor,
        lineCogsCrcMinor: row.item.lineCogsCrcMinor,
      });
      itemsBySale.set(row.item.saleId, list);
    }

    return headerRows.map((row) => ({
      id: row.id,
      saleDate: row.saleDate,
      channel: row.channel as SaleChannel,
      paymentMethod: row.paymentMethod as PaymentMethod,
      paymentReference: row.paymentReference,
      customerName: row.customerName,
      currency: row.currency as CurrencyCode,
      exchangeRateUsed: row.exchangeRateUsed,
      subtotalNetOriginalMinor: row.subtotalNetOriginalMinor,
      vatOriginalMinor: row.vatOriginalMinor,
      totalGrossOriginalMinor: row.totalGrossOriginalMinor,
      subtotalNetCrcMinor: row.subtotalNetCrcMinor,
      vatCrcMinor: row.vatCrcMinor,
      totalGrossCrcMinor: row.totalGrossCrcMinor,
      totalCogsCrcMinor: row.totalCogsCrcMinor,
      notes: row.notes,
      createdByUserId: row.createdByUserId,
      createdAt: row.createdAt,
      items: itemsBySale.get(row.id) ?? [],
    }));
  }

  async getSummary(range?: DateRangeFilter): Promise<SalesSummary> {
    const conditions = [];
    if (range?.from) {
      conditions.push(gte(sales.saleDate, range.from));
    }
    if (range?.to) {
      conditions.push(lte(sales.saleDate, range.to));
    }

    const headerRows = await this.database
      .select()
      .from(sales)
      .where(conditions.length > 0 ? and(...conditions) : undefined);

    if (headerRows.length === 0) {
      return {
        totalSales: 0,
        totalUnitsSold: 0,
        subtotalNetCrcMinor: 0n,
        vatCollectedCrcMinor: 0n,
        totalGrossCrcMinor: 0n,
        totalCogsCrcMinor: 0n,
      };
    }

    const saleIds = headerRows.map((r) => r.id);
    const itemRows = await this.database
      .select({ quantity: saleItems.quantity })
      .from(saleItems)
      .where(inArray(saleItems.saleId, saleIds));

    let subtotalNetCrcMinor = 0n;
    let vatCollectedCrcMinor = 0n;
    let totalGrossCrcMinor = 0n;
    let totalCogsCrcMinor = 0n;

    for (const row of headerRows) {
      subtotalNetCrcMinor += row.subtotalNetCrcMinor;
      vatCollectedCrcMinor += row.vatCrcMinor;
      totalGrossCrcMinor += row.totalGrossCrcMinor;
      totalCogsCrcMinor += row.totalCogsCrcMinor;
    }

    const totalUnitsSold = itemRows.reduce((sum, item) => sum + item.quantity, 0);

    return {
      totalSales: headerRows.length,
      totalUnitsSold,
      subtotalNetCrcMinor,
      vatCollectedCrcMinor,
      totalGrossCrcMinor,
      totalCogsCrcMinor,
    };
  }
}

export class InMemorySaleRepository implements SaleRepository {
  readonly records: SaleRecord[] = [];

  constructor(private readonly store: InMemoryCatalogStore = createInMemoryCatalogStore()) {}

  async recordSale(data: CreateSalePersistenceData): Promise<SaleRecord> {
    const requestedQtyByProduct = new Map<string, number>();
    for (const line of data.items) {
      requestedQtyByProduct.set(
        line.productId,
        (requestedQtyByProduct.get(line.productId) ?? 0) + line.quantity,
      );
    }

    for (const [productId, qty] of requestedQtyByProduct.entries()) {
      const prod = this.store.products.get(productId);
      if (!prod) {
        throw new SaleProductNotFoundError(productId);
      }
      if (prod.stockQuantity < qty) {
        throw new SaleInsufficientStockError(prod.sku, prod.stockQuantity, qty);
      }
    }

    const now = new Date();
    const saleId = crypto.randomUUID();
    const persistedItems: SaleItemRecord[] = [];
    let totalCogsCrcMinor = 0n;

    for (const line of data.items) {
      const prod = this.store.products.get(line.productId);
      if (!prod) throw new SaleProductNotFoundError(line.productId);

      const previousStock = prod.stockQuantity;
      const resultingStock = previousStock - line.quantity;
      const unitCostCrcSnapshotMinor = prod.avgUnitCostCrcMinor;
      const lineCogsCrcMinor = unitCostCrcSnapshotMinor * BigInt(line.quantity);
      totalCogsCrcMinor += lineCogsCrcMinor;

      this.store.products.set(prod.id, {
        ...prod,
        stockQuantity: resultingStock,
        updatedAt: now,
      });

      this.store.movements.push({
        id: crypto.randomUUID(),
        productId: prod.id,
        movementType: 'sale_out',
        quantityDelta: -line.quantity,
        previousStock,
        resultingStock,
        reason: `Venta registrada (${data.channel})`,
        referenceType: 'sale',
        referenceId: saleId,
        createdByUserId: data.createdByUserId,
        createdAt: now,
      });

      persistedItems.push({
        id: crypto.randomUUID(),
        saleId,
        productId: prod.id,
        productSku: prod.sku,
        productName: prod.name,
        quantity: line.quantity,
        unitPriceGrossOriginalMinor: line.unitPriceGrossOriginalMinor,
        vatRateBps: line.vatRateBps,
        lineNetOriginalMinor: line.lineNetOriginalMinor,
        lineVatOriginalMinor: line.lineVatOriginalMinor,
        lineGrossOriginalMinor: line.lineGrossOriginalMinor,
        lineGrossCrcMinor: line.lineGrossCrcMinor,
        unitCostCrcSnapshotMinor,
        lineCogsCrcMinor,
      });
    }

    const record: SaleRecord = {
      id: saleId,
      saleDate: data.saleDate,
      channel: data.channel,
      paymentMethod: data.paymentMethod,
      paymentReference: data.paymentReference,
      customerName: data.customerName,
      currency: data.currency,
      exchangeRateUsed: data.exchangeRateUsed,
      subtotalNetOriginalMinor: data.subtotalNetOriginalMinor,
      vatOriginalMinor: data.vatOriginalMinor,
      totalGrossOriginalMinor: data.totalGrossOriginalMinor,
      subtotalNetCrcMinor: data.subtotalNetCrcMinor,
      vatCrcMinor: data.vatCrcMinor,
      totalGrossCrcMinor: data.totalGrossCrcMinor,
      totalCogsCrcMinor,
      notes: data.notes,
      createdByUserId: data.createdByUserId,
      createdAt: now,
      items: persistedItems,
    };

    this.records.push(record);
    return record;
  }

  async listSales(limit: number = 50): Promise<SaleRecord[]> {
    return [...this.records]
      .sort((a, b) => b.saleDate.getTime() - a.saleDate.getTime())
      .slice(0, limit);
  }

  async getSummary(range?: DateRangeFilter): Promise<SalesSummary> {
    const filtered = this.records.filter((sale) => {
      if (range?.from && sale.saleDate < range.from) return false;
      if (range?.to && sale.saleDate > range.to) return false;
      return true;
    });

    let subtotalNetCrcMinor = 0n;
    let vatCollectedCrcMinor = 0n;
    let totalGrossCrcMinor = 0n;
    let totalCogsCrcMinor = 0n;
    let totalUnitsSold = 0;

    for (const sale of filtered) {
      subtotalNetCrcMinor += sale.subtotalNetCrcMinor;
      vatCollectedCrcMinor += sale.vatCrcMinor;
      totalGrossCrcMinor += sale.totalGrossCrcMinor;
      totalCogsCrcMinor += sale.totalCogsCrcMinor;
      for (const item of sale.items) {
        totalUnitsSold += item.quantity;
      }
    }

    return {
      totalSales: filtered.length,
      totalUnitsSold,
      subtotalNetCrcMinor,
      vatCollectedCrcMinor,
      totalGrossCrcMinor,
      totalCogsCrcMinor,
    };
  }
}
