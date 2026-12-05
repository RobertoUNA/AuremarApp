'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/core/auth';
import { requireAdminSession } from '@/core/auth/session';
import { createExchangeRateService } from '@/modules/exchange-rate';

export interface ManualRateActionState {
  readonly ok: boolean;
  readonly error: string | null;
  readonly updatedAt?: number;
}

const manualOverrideSchema = z.object({
  buyRate: z.string().trim().min(1, 'Ingresa el tipo de cambio de compra.'),
  sellRate: z.string().trim().min(1, 'Ingresa el tipo de cambio de venta.'),
  notes: z.string().trim().optional(),
});

export async function refreshExchangeRateAction(): Promise<{
  ok: boolean;
  error: string | null;
}> {
  await requireAdminSession();

  try {
    const service = createExchangeRateService();
    const result = await service.getActiveRate({ forceRefresh: true });
    revalidatePath('/admin', 'layout');

    if (result.syncError) {
      return { ok: false, error: result.syncError };
    }
    return { ok: true, error: null };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'No fue posible sincronizar el tipo de cambio.',
    };
  }
}

export async function setManualExchangeRateAction(
  _prevState: ManualRateActionState,
  formData: FormData,
): Promise<ManualRateActionState> {
  const session = await requireAdminSession();
  const parsed = manualOverrideSchema.safeParse({
    buyRate: formData.get('buyRate'),
    sellRate: formData.get('sellRate'),
    notes: formData.get('notes'),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Datos de tipo de cambio inválidos.',
    };
  }

  const effectiveNotes =
    parsed.data.notes && parsed.data.notes.length >= 3
      ? parsed.data.notes
      : 'Actualización manual desde consola';

  try {
    const service = createExchangeRateService();
    await service.setManualRate({
      buyRate: parsed.data.buyRate,
      sellRate: parsed.data.sellRate,
      notes: effectiveNotes,
      userId: session.user.id,
    });

    revalidatePath('/admin', 'layout');
    return {
      ok: true,
      error: null,
      updatedAt: Date.now(),
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : 'No fue posible guardar el tipo de cambio manual.',
    };
  }
}

export async function signOutAdminAction(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });
  redirect('/admin/login');
}
