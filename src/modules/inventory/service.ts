import { z } from 'zod';
import { DrizzleInventoryRepository, type InventoryRepository } from './repository';
import type {
  InventoryMovementRecord,
  InventorySummary,
  RecordManualAdjustmentInput,
  StockAdjustmentResult,
  StockHealthStatus,
} from './types';

const manualAdjustmentSchema = z
  .object({
    productId: z.string().uuid('Producto inválido.'),
    mode: z.enum(['manual_in', 'sample_gift', 'shrinkage', 'recount_adjustment']),
    quantity: z.coerce.number().int('La cantidad debe ser un número entero.'),
    reason: z.string().trim().min(3, 'Indica un motivo breve para la auditoría del kardex.'),
    userId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'recount_adjustment') {
      if (data.quantity < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['quantity'],
          message: 'El conteo físico no puede ser menor que cero.',
        });
      }
      return;
    }

    if (data.quantity <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['quantity'],
        message: 'La cantidad del movimiento debe ser al menos 1 unidad.',
      });
    }
  });

/**
 * Pure domain classifier for inventory stock alerts.
 */
export function getStockHealthStatus(
  stockQuantity: number,
  minStockAlert: number,
): StockHealthStatus {
  if (stockQuantity <= 0) {
    return 'out_of_stock';
  }
  if (stockQuantity <= minStockAlert) {
    return 'low_stock';
  }
  return 'in_stock';
}

export class InventoryService {
  constructor(private readonly repository: InventoryRepository = new DrizzleInventoryRepository()) {}

  async recordManualAdjustment(input: RecordManualAdjustmentInput): Promise<StockAdjustmentResult> {
    const parsed = manualAdjustmentSchema.parse(input);

    return this.repository.applyStockAdjustment({
      productId: parsed.productId,
      movementType: parsed.mode,
      computeDelta: (currentStock) => {
        switch (parsed.mode) {
          case 'manual_in':
            return parsed.quantity;
          case 'sample_gift':
          case 'shrinkage':
            return -parsed.quantity;
          case 'recount_adjustment':
            return parsed.quantity - currentStock;
        }
      },
      reason: parsed.reason,
      referenceType: 'manual_adjustment',
      createdByUserId: parsed.userId ?? null,
    });
  }

  async listProductMovements(
    productId: string,
    limit: number = 25,
  ): Promise<InventoryMovementRecord[]> {
    return this.repository.listMovementsByProduct(productId, limit);
  }

  async getSummary(): Promise<InventorySummary> {
    return this.repository.getSummary();
  }
}

export function createInventoryService(repository?: InventoryRepository): InventoryService {
  return new InventoryService(repository);
}
