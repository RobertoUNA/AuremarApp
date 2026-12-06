'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { InsufficientStockError } from '@/modules/inventory';
import {
  createReceivingService,
  ReceivingCountNotFoundError,
  ReceivingCountStateError,
  type ReceivingLineResolution,
} from '@/modules/receiving';

export interface ReceivingActionResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly countId?: string;
  readonly message?: string;
}

const uuidSchema = z.string().uuid('Identificador inválido.');

function formatError(error: unknown, fallback: string): string {
  if (
    error instanceof ReceivingCountNotFoundError ||
    error instanceof ReceivingCountStateError ||
    error instanceof InsufficientStockError
  ) {
    return error.message;
  }
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? fallback;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}

function revalidateAll(): void {
  revalidatePath('/admin', 'layout');
}

export async function openReceivingCountAction(input: {
  readonly title: string;
  readonly purchaseIds: readonly string[];
  readonly notes?: string | null;
}): Promise<ReceivingActionResult> {
  const session = await requireAdminSession();

  try {
    const service = createReceivingService();
    const created = await service.openCount({
      title: input.title,
      purchaseIds: input.purchaseIds,
      notes: input.notes ?? null,
      createdByUserId: session.user.id,
    });
    revalidateAll();
    return { ok: true, error: null, countId: created.id };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo abrir la conciliación física.') };
  }
}

export async function recordReceivingScanAction(input: {
  readonly countId: string;
  readonly barcode?: string | null;
  readonly productId?: string | null;
  readonly delta?: number;
}): Promise<ReceivingActionResult> {
  await requireAdminSession();

  try {
    const service = createReceivingService();
    const result = await service.recordScan(input);
    revalidateAll();
    const label = result.unknownBarcode
      ? `Código sin registrar (${result.line.barcodeScanned}) · sobrante (${result.line.receivedQty})`
      : result.matchedExpected
        ? `${result.line.productNameSnapshot}: ${result.line.receivedQty} / ${result.line.expectedQty}`
        : `${result.line.productNameSnapshot} (sobrante fuera de factura: ${result.line.receivedQty})`;
    return { ok: true, error: null, message: label };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo registrar el escaneo.') };
  }
}

export async function setReceivingLineQtyAction(
  countId: string,
  lineId: string,
  receivedQty: number,
): Promise<ReceivingActionResult> {
  await requireAdminSession();

  const ids = z.object({ countId: uuidSchema, lineId: uuidSchema }).safeParse({ countId, lineId });
  if (!ids.success) return { ok: false, error: 'Datos inválidos.' };

  try {
    const service = createReceivingService();
    await service.setLineQuantity(ids.data.countId, ids.data.lineId, receivedQty);
    revalidateAll();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo actualizar la cantidad.') };
  }
}

export async function setReceivingLineResolutionAction(
  countId: string,
  lineId: string,
  resolution: Exclude<ReceivingLineResolution, 'pending' | 'matched'>,
  notes?: string | null,
): Promise<ReceivingActionResult> {
  await requireAdminSession();

  const parsed = z
    .object({
      countId: uuidSchema,
      lineId: uuidSchema,
      resolution: z.enum(['adjust_stock', 'ignore_personal', 'leave_pending']),
    })
    .safeParse({ countId, lineId, resolution });
  if (!parsed.success) return { ok: false, error: 'Resolución inválida.' };

  try {
    const service = createReceivingService();
    await service.setLineResolution(
      parsed.data.countId,
      parsed.data.lineId,
      parsed.data.resolution,
      notes,
    );
    revalidateAll();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo guardar la resolución.') };
  }
}

export async function closeReceivingCountAction(countId: string): Promise<ReceivingActionResult> {
  const session = await requireAdminSession();
  const parsed = uuidSchema.safeParse(countId);
  if (!parsed.success) return { ok: false, error: 'Conciliación inválida.' };

  try {
    const service = createReceivingService();
    const closed = await service.closeCount(parsed.data, session.user.id);
    revalidateAll();
    return {
      ok: true,
      error: null,
      message: `Conciliación cerrada (${closed.summary?.adjustmentsApplied ?? 0} ajuste(s) aplicado(s)).`,
    };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo cerrar la conciliación.') };
  }
}

export async function cancelReceivingCountAction(countId: string): Promise<ReceivingActionResult> {
  await requireAdminSession();
  const parsed = uuidSchema.safeParse(countId);
  if (!parsed.success) return { ok: false, error: 'Conciliación inválida.' };

  try {
    const service = createReceivingService();
    await service.cancelCount(parsed.data);
    revalidateAll();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: formatError(error, 'No se pudo cancelar la conciliación.') };
  }
}
