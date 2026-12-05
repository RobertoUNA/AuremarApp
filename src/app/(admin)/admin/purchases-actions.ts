'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { createExchangeRateService } from '@/modules/exchange-rate';
import {
  createPurchaseService,
  PurchaseProductNotFoundError,
} from '@/modules/purchases';
import type { FormActionResult } from './catalog-actions';

const itemPayloadSchema = z.object({
  productId: z.string().uuid('Selecciona un producto válido en cada línea.'),
  quantity: z.coerce.number().int().min(1, 'La cantidad debe ser al menos 1 unidad.'),
  finalUnitCostMajor: z.string().trim().min(1, 'Ingresa el costo unitario final.'),
});

const purchaseFormSchema = z.object({
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  purchaseDate: z.string().trim().optional(),
  sourceDocumentRef: z.string().trim().optional(),
  taxRateInformativeBps: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  itemsJson: z.string().min(2, 'Agrega al menos un producto.'),
});

export async function recordPurchaseAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  const session = await requireAdminSession();

  const parsed = purchaseFormSchema.safeParse({
    currency: formData.get('currency') ?? 'CRC',
    purchaseDate: formData.get('purchaseDate') ? String(formData.get('purchaseDate')) : undefined,
    sourceDocumentRef: formData.get('sourceDocumentRef')
      ? String(formData.get('sourceDocumentRef'))
      : undefined,
    taxRateInformativeBps: formData.get('taxRateInformativeBps')
      ? String(formData.get('taxRateInformativeBps'))
      : undefined,
    notes: formData.get('notes') ? String(formData.get('notes')) : undefined,
    itemsJson: formData.get('itemsJson'),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos de la compra.',
    };
  }

  let parsedItems: z.infer<typeof itemPayloadSchema>[];
  try {
    const rawItems: unknown = JSON.parse(parsed.data.itemsJson);
    parsedItems = z
      .array(itemPayloadSchema)
      .min(1, 'Agrega al menos un producto a la compra.')
      .parse(rawItems);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof z.ZodError
          ? (error.issues[0]?.message ?? 'Revisa las líneas de productos.')
          : 'Formato inválido en las líneas de compra.',
    };
  }

  try {
    const exchangeRateService = createExchangeRateService();
    const rateResult = await exchangeRateService.getActiveRate();

    const taxBpsRaw = parsed.data.taxRateInformativeBps;
    const taxRateInformativeBps =
      taxBpsRaw && taxBpsRaw !== 'NONE' ? Number.parseInt(taxBpsRaw, 10) : null;

    const purchaseDate = parsed.data.purchaseDate
      ? new Date(`${parsed.data.purchaseDate}T12:00:00`)
      : new Date();

    const purchaseService = createPurchaseService();
    await purchaseService.recordPurchase({
      purchaseDate: Number.isNaN(purchaseDate.getTime()) ? new Date() : purchaseDate,
      currency: parsed.data.currency,
      exchangeRateUsed: rateResult.snapshot.sellRate,
      items: parsedItems,
      taxRateInformativeBps:
        taxRateInformativeBps !== null && Number.isFinite(taxRateInformativeBps)
          ? taxRateInformativeBps
          : null,
      sourceDocumentRef: parsed.data.sourceDocumentRef || null,
      sourceChannel: 'manual',
      notes: parsed.data.notes || null,
      createdByUserId: session.user.id,
    });

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    if (error instanceof PurchaseProductNotFoundError) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : 'No fue posible registrar la compra.',
    };
  }
}
