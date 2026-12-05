'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/core/auth';
import { requireAdminSession } from '@/core/auth/session';
import { createExchangeRateService } from '@/modules/exchange-rate';

const manualOverrideSchema = z.object({
  buyRate: z.string().trim().min(1),
  sellRate: z.string().trim().min(1),
  notes: z.string().trim().min(3, 'Debe indicar una nota de auditoría.'),
});

export async function refreshExchangeRateAction(): Promise<void> {
  await requireAdminSession();
  const service = createExchangeRateService();
  await service.getActiveRate({ forceRefresh: true });
  revalidatePath('/admin');
}

export async function setManualExchangeRateAction(formData: FormData): Promise<void> {
  const session = await requireAdminSession();
  const parsed = manualOverrideSchema.parse({
    buyRate: formData.get('buyRate'),
    sellRate: formData.get('sellRate'),
    notes: formData.get('notes'),
  });

  const service = createExchangeRateService();
  await service.setManualRate({
    buyRate: parsed.buyRate,
    sellRate: parsed.sellRate,
    notes: parsed.notes,
    userId: session.user.id,
  });

  revalidatePath('/admin');
}

export async function signOutAdminAction(): Promise<void> {
  await auth.api.signOut({
    headers: await headers(),
  });
  redirect('/admin/login');
}
