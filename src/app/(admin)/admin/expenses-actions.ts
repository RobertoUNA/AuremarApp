'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { createExpenseService } from '@/modules/expenses';
import type { FormActionResult } from './catalog-actions';

const expenseFormSchema = z.object({
  category: z.enum(['packaging', 'shipping', 'marketing', 'platform', 'other']),
  description: z.string().trim().min(3, 'Describe brevemente el gasto.'),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  amountMajor: z.string().trim().min(1, 'Ingresa el monto del gasto.'),
  paymentMethod: z
    .enum(['sinpe_movil', 'bank_transfer', 'cash', 'card'])
    .default('sinpe_movil'),
  expenseDate: z.string().trim().optional(),
  receiptRef: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export async function recordExpenseAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  const session = await requireAdminSession();

  const parsed = expenseFormSchema.safeParse({
    category: formData.get('category'),
    description: formData.get('description'),
    currency: formData.get('currency') ?? 'CRC',
    amountMajor: formData.get('amountMajor'),
    paymentMethod: formData.get('paymentMethod') ?? 'sinpe_movil',
    expenseDate: formData.get('expenseDate') ? String(formData.get('expenseDate')) : undefined,
    receiptRef: formData.get('receiptRef') ? String(formData.get('receiptRef')) : undefined,
    notes: formData.get('notes') ? String(formData.get('notes')) : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos del gasto.',
    };
  }

  try {
    const exchangeRateService = createExchangeRateService();
    const rateResult = await exchangeRateService.getActiveRate();

    const expenseDate = parsed.data.expenseDate
      ? new Date(`${parsed.data.expenseDate}T12:00:00`)
      : new Date();

    const expenseService = createExpenseService();
    await expenseService.recordExpense({
      expenseDate: Number.isNaN(expenseDate.getTime()) ? new Date() : expenseDate,
      category: parsed.data.category,
      description: parsed.data.description,
      currency: parsed.data.currency,
      exchangeRateUsed: rateResult.snapshot.sellRate,
      amountMajor: parsed.data.amountMajor,
      paymentMethod: parsed.data.paymentMethod,
      receiptRef: parsed.data.receiptRef || null,
      notes: parsed.data.notes || null,
      createdByUserId: session.user.id,
    });

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'No fue posible registrar el gasto.',
    };
  }
}
