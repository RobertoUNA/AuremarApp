import { z } from 'zod';
import { db, type DatabaseClient } from '@/core/db/client';
import { CatalogService, DrizzleCatalogRepository } from '@/modules/catalog';
import { DrizzleInventoryRepository, InventoryService } from '@/modules/inventory';
import { DrizzleReceivingRepository, type ReceivingRepository } from './repository';
import {
  ReceivingCountNotFoundError,
  ReceivingCountStateError,
  type OpenReceivingCountInput,
  type ReceivingCountLineView,
  type ReceivingCountSummary,
  type ReceivingCountView,
  type ReceivingLineResolution,
  type RecordScanInput,
  type RecordScanResult,
} from './types';

const openCountSchema = z.object({
  title: z.string().trim().min(2, 'Ingresa un nombre para la conciliación.').max(140),
  purchaseIds: z
    .array(z.string().uuid('Compra inválida.'))
    .min(1, 'Selecciona al menos una compra para conciliar.'),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((v) => v || null)
    .nullable()
    .optional(),
  createdByUserId: z.string().trim().min(1).nullable().optional(),
});

const scanSchema = z.object({
  countId: z.string().uuid('Conciliación inválida.'),
  barcode: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .transform((v) => v || null)
    .nullable()
    .optional(),
  productId: z.string().uuid('Producto inválido.').nullable().optional(),
  delta: z.coerce.number().int().min(1).max(10_000).default(1),
});

export interface ReceivingCloseRunner {
  run<T>(
    work: (deps: {
      readonly receiving: ReceivingRepository;
      readonly inventory: InventoryService;
    }) => Promise<T>,
  ): Promise<T>;
}

export class DrizzleReceivingCloseRunner implements ReceivingCloseRunner {
  constructor(private readonly database: DatabaseClient = db) {}

  run<T>(
    work: (deps: {
      readonly receiving: ReceivingRepository;
      readonly inventory: InventoryService;
    }) => Promise<T>,
  ): Promise<T> {
    return this.database.transaction(async (tx) => {
      const client = tx as unknown as DatabaseClient;
      return work({
        receiving: new DrizzleReceivingRepository(client),
        inventory: new InventoryService(new DrizzleInventoryRepository(client)),
      });
    });
  }
}

export interface ReceivingServiceDeps {
  readonly repository: ReceivingRepository;
  readonly catalog: CatalogService;
  readonly inventory: InventoryService;
  readonly closeRunner?: ReceivingCloseRunner;
}

export class ReceivingService {
  private readonly closeRunner: ReceivingCloseRunner;

  constructor(private readonly deps: ReceivingServiceDeps) {
    this.closeRunner = deps.closeRunner ?? {
      run: (work) =>
        work({
          receiving: deps.repository,
          inventory: deps.inventory,
        }),
    };
  }

  async openCount(input: OpenReceivingCountInput): Promise<ReceivingCountView> {
    const parsed = openCountSchema.parse(input);
    const uniquePurchaseIds = [...new Set(parsed.purchaseIds)];
    const expected = await this.deps.repository.getExpectedProductsForPurchases(uniquePurchaseIds);

    if (expected.length === 0) {
      throw new ReceivingCountStateError(
        'Las compras seleccionadas no tienen líneas de inventario para conciliar.',
      );
    }

    return this.deps.repository.createCount({
      title: parsed.title,
      purchaseIds: uniquePurchaseIds,
      notes: parsed.notes ?? null,
      createdByUserId: parsed.createdByUserId ?? null,
      lines: expected.map((item) => ({
        productId: item.productId,
        barcodeScanned: item.productBarcode,
        productNameSnapshot: item.productName,
        productSkuSnapshot: item.productSku,
        expectedQty: item.expectedQty,
        receivedQty: 0,
        resolution: 'pending',
      })),
    });
  }

  async getCount(countId: string): Promise<ReceivingCountView> {
    const count = await this.deps.repository.getCount(countId);
    if (!count) throw new ReceivingCountNotFoundError(countId);
    return count;
  }

  listCounts(limit?: number): Promise<ReceivingCountView[]> {
    return this.deps.repository.listCounts(limit);
  }

  private async requireOpenCount(countId: string): Promise<ReceivingCountView> {
    const count = await this.getCount(countId);
    if (count.status !== 'open') {
      throw new ReceivingCountStateError('Esta conciliación ya está cerrada o cancelada.');
    }
    return count;
  }

  /**
   * Registra un escaneo (por código de barras o producto elegido manualmente).
   * Suma `delta` (por defecto 1) a la línea correspondiente o crea una línea sobrante.
   */
  async recordScan(input: RecordScanInput): Promise<RecordScanResult> {
    const parsed = scanSchema.parse(input);
    if (!parsed.barcode && !parsed.productId) {
      throw new ReceivingCountStateError('Indica un código de barras o selecciona un producto.');
    }

    const count = await this.requireOpenCount(parsed.countId);

    // 1. Buscar primero en las líneas existentes del conteo
    let targetLine: ReceivingCountLineView | undefined;
    if (parsed.productId) {
      targetLine = count.lines.find((line) => line.productId === parsed.productId);
    } else if (parsed.barcode) {
      targetLine = count.lines.find(
        (line) =>
          line.productBarcode === parsed.barcode || line.barcodeScanned === parsed.barcode,
      );
    }

    if (targetLine) {
      const nextQty = targetLine.receivedQty + parsed.delta;
      const nextResolution: ReceivingLineResolution =
        nextQty === targetLine.expectedQty ? 'matched' : 'pending';
      const updated = await this.deps.repository.updateLine(targetLine.id, {
        receivedQty: nextQty,
        resolution: nextResolution,
      });
      if (!updated) throw new ReceivingCountStateError('No se pudo actualizar la línea.');
      return {
        line: updated,
        matchedExpected: targetLine.expectedQty > 0,
        unknownBarcode: targetLine.productId === null,
      };
    }

    // 2. No estaba en las compras esperadas → buscar en catálogo para registrarlo como sobrante
    const catalogProducts = await this.deps.catalog.listProducts();
    const matchedProduct = parsed.productId
      ? catalogProducts.find((p) => p.id === parsed.productId)
      : catalogProducts.find((p) => p.barcode === parsed.barcode);

    if (matchedProduct) {
      // Comprobar de nuevo por productId si vino por barcode
      const byProduct = count.lines.find((line) => line.productId === matchedProduct.id);
      if (byProduct) {
        const nextQty = byProduct.receivedQty + parsed.delta;
        const nextResolution: ReceivingLineResolution =
          nextQty === byProduct.expectedQty ? 'matched' : 'pending';
        const updated = await this.deps.repository.updateLine(byProduct.id, {
          receivedQty: nextQty,
          resolution: nextResolution,
        });
        if (!updated) throw new ReceivingCountStateError('No se pudo actualizar la línea.');
        return { line: updated, matchedExpected: byProduct.expectedQty > 0, unknownBarcode: false };
      }

      const added = await this.deps.repository.addLine(count.id, {
        productId: matchedProduct.id,
        barcodeScanned: parsed.barcode ?? matchedProduct.barcode,
        productNameSnapshot: matchedProduct.name,
        productSkuSnapshot: matchedProduct.sku,
        expectedQty: 0,
        receivedQty: parsed.delta,
        resolution: 'pending',
      });
      return { line: added, matchedExpected: false, unknownBarcode: false };
    }

    // 3. Código de barras desconocido (no existe en el catálogo)
    const code = parsed.barcode!;
    const added = await this.deps.repository.addLine(count.id, {
      productId: null,
      barcodeScanned: code,
      productNameSnapshot: `Producto sin registrar (${code})`,
      productSkuSnapshot: null,
      expectedQty: 0,
      receivedQty: parsed.delta,
      resolution: 'pending',
    });
    return { line: added, matchedExpected: false, unknownBarcode: true };
  }

  async setLineQuantity(
    countId: string,
    lineId: string,
    receivedQty: number,
  ): Promise<ReceivingCountLineView> {
    if (!Number.isInteger(receivedQty) || receivedQty < 0) {
      throw new ReceivingCountStateError('La cantidad recibida debe ser un entero mayor o igual a 0.');
    }
    const count = await this.requireOpenCount(countId);
    const line = count.lines.find((item) => item.id === lineId);
    if (!line) throw new ReceivingCountStateError('No se encontró la línea en la conciliación.');

    const nextResolution: ReceivingLineResolution =
      receivedQty === line.expectedQty ? 'matched' : 'pending';
    const updated = await this.deps.repository.updateLine(line.id, {
      receivedQty,
      resolution: nextResolution,
    });
    if (!updated) throw new ReceivingCountStateError('No se pudo actualizar la cantidad.');
    return updated;
  }

  async setLineResolution(
    countId: string,
    lineId: string,
    resolution: Exclude<ReceivingLineResolution, 'pending' | 'matched'>,
    notes?: string | null,
  ): Promise<ReceivingCountLineView> {
    const count = await this.requireOpenCount(countId);
    const line = count.lines.find((item) => item.id === lineId);
    if (!line) throw new ReceivingCountStateError('No se encontró la línea en la conciliación.');

    if (resolution === 'adjust_stock' && !line.productId) {
      throw new ReceivingCountStateError(
        'No se puede ajustar el inventario de un código que no existe en el catálogo.',
      );
    }

    const updated = await this.deps.repository.updateLine(line.id, {
      resolution,
      resolutionNotes: notes?.trim() || null,
    });
    if (!updated) throw new ReceivingCountStateError('No se pudo guardar la resolución.');
    return updated;
  }

  /**
   * Cierra la conciliación en una sola transacción: aplica los ajustes de inventario
   * de las discrepancias marcadas como `adjust_stock` y guarda el resumen final.
   */
  async closeCount(countId: string, userId: string | null = null): Promise<ReceivingCountView> {
    return this.closeRunner.run(async ({ receiving, inventory }) => {
      const count = await receiving.getCount(countId);
      if (!count) throw new ReceivingCountNotFoundError(countId);
      if (count.status !== 'open') {
        throw new ReceivingCountStateError('Esta conciliación ya está cerrada o cancelada.');
      }

      const unresolved = count.lines.filter(
        (line) => line.delta !== 0 && line.resolution === 'pending',
      );
      if (unresolved.length > 0) {
        throw new ReceivingCountStateError(
          `Hay ${unresolved.length} discrepancia(s) sin resolver antes de cerrar la conciliación.`,
        );
      }

      let adjustmentsApplied = 0;
      let matchedLines = 0;
      let shortageLines = 0;
      let surplusLines = 0;
      let totalExpectedUnits = 0;
      let totalReceivedUnits = 0;

      for (const line of count.lines) {
        totalExpectedUnits += line.expectedQty;
        totalReceivedUnits += line.receivedQty;

        if (line.delta === 0) {
          matchedLines += 1;
          if (line.resolution !== 'matched') {
            await receiving.updateLine(line.id, { resolution: 'matched' });
          }
          continue;
        }

        if (line.delta < 0) shortageLines += 1;
        if (line.delta > 0) surplusLines += 1;

        if (line.resolution === 'adjust_stock' && line.productId) {
          const reasonSuffix = line.resolutionNotes ? ` (${line.resolutionNotes})` : '';
          await inventory.recordManualAdjustment({
            productId: line.productId,
            mode: line.delta < 0 ? 'shrinkage' : 'manual_in',
            quantity: Math.abs(line.delta),
            reason: `Conciliación física "${count.title}"${reasonSuffix}`,
            userId,
          });
          adjustmentsApplied += 1;
        }
      }

      const summary: ReceivingCountSummary = {
        totalLines: count.lines.length,
        totalExpectedUnits,
        totalReceivedUnits,
        matchedLines,
        shortageLines,
        surplusLines,
        adjustmentsApplied,
      };

      await receiving.setCountStatus(count.id, 'closed', summary);
      const closed = await receiving.getCount(count.id);
      if (!closed) throw new ReceivingCountNotFoundError(count.id);
      return closed;
    });
  }

  async cancelCount(countId: string): Promise<void> {
    await this.requireOpenCount(countId);
    await this.deps.repository.setCountStatus(countId, 'cancelled');
  }
}

export function createReceivingService(): ReceivingService {
  return new ReceivingService({
    repository: new DrizzleReceivingRepository(),
    catalog: new CatalogService(new DrizzleCatalogRepository()),
    inventory: new InventoryService(new DrizzleInventoryRepository()),
    closeRunner: new DrizzleReceivingCloseRunner(),
  });
}
