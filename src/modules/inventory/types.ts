import type { ProductRecord } from '@/modules/catalog/types';

export type InventoryMovementType =
  | 'initial_count'
  | 'manual_in'
  | 'recount_adjustment'
  | 'shrinkage'
  | 'sample_gift'
  | 'purchase_in'
  | 'sale_out'
  | 'sale_cancel_in';

export type ManualAdjustmentMode =
  | 'manual_in'
  | 'sample_gift'
  | 'shrinkage'
  | 'recount_adjustment';

export type StockHealthStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface InventoryMovementRecord {
  readonly id: string;
  readonly productId: string;
  readonly movementType: InventoryMovementType;
  readonly quantityDelta: number;
  readonly previousStock: number;
  readonly resultingStock: number;
  readonly reason: string;
  readonly referenceType: string | null;
  readonly referenceId: string | null;
  readonly createdByUserId: string | null;
  readonly createdAt: Date;
}

export interface InventorySummary {
  readonly totalProducts: number;
  readonly activeProducts: number;
  readonly totalUnits: number;
  readonly lowStockCount: number;
  readonly outOfStockCount: number;
}

export interface RecordManualAdjustmentInput {
  readonly productId: string;
  readonly mode: ManualAdjustmentMode;
  readonly quantity: number;
  readonly reason: string;
  readonly userId?: string | null;
}

export interface StockAdjustmentResult {
  readonly product: ProductRecord;
  readonly movement: InventoryMovementRecord;
}

export class InsufficientStockError extends Error {
  constructor(sku: string, available: number, requestedDeduction: number) {
    super(
      `Stock insuficiente para "${sku}": disponibles ${available} unidades, intento de salida por ${requestedDeduction}.`,
    );
    this.name = 'InsufficientStockError';
  }
}

export class InventoryProductNotFoundError extends Error {
  constructor(productId: string) {
    super(`No existe el producto en inventario (${productId}).`);
    this.name = 'InventoryProductNotFoundError';
  }
}

export class NoStockChangeError extends Error {
  constructor() {
    super('El conteo físico ingresado coincide con las existencias actuales; no hay diferencia que ajustar.');
    this.name = 'NoStockChangeError';
  }
}
