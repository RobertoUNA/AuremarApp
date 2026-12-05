'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { STANDARD_CR_VAT_BPS } from '@/core/money';
import { createExchangeRateService } from '@/modules/exchange-rate';
import {
  createSaleService,
  SaleInsufficientStockError,
  SaleProductNotFoundError,
} from '@/modules/sales';
import type { FormActionResult } from './catalog-actions';

const saleItemPayloadSchema = z.object({
  productId: z.string().uuid('Selecciona un producto válido.'),
  quantity: z.coerce.number().int().min(1, 'La cantidad debe ser al menos 1.'),
  unitPriceGrossMajor: z.string().trim().min(1, 'Ingresa el precio unitario.'),
});

const saleFormSchema = z.object({
  channel: z.enum(['instagram', 'whatsapp', 'in_person', 'fair', 'web']).default('whatsapp'),
  paymentMethod: z
    .enum(['sinpe_movil', 'bank_transfer', 'cash', 'card'])
    .default('sinpe_movil'),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  saleDate: z.string().trim().optional(),
  customerName: z.string().trim().optional(),
  paymentReference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  itemsJson: z.string().min(2, 'Agrega al menos un producto.'),
});

export async function recordSaleAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  const session = await requireAdminSession();

  const parsed = saleFormSchema.safeParse({
    channel: formData.get('channel') ?? 'whatsapp',
    paymentMethod: formData.get('paymentMethod') ?? 'sinpe_movil',
    currency: formData.get('currency') ?? 'CRC',
    saleDate: formData.get('saleDate') ? String(formData.get('saleDate')) : undefined,
    customerName: formData.get('customerName') ? String(formData.get('customerName')) : undefined,
    paymentReference: formData.get('paymentReference')
      ? String(formData.get('paymentReference'))
      : undefined,
    notes: formData.get('notes') ? String(formData.get('notes')) : undefined,
    itemsJson: formData.get('itemsJson'),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos de la venta.',
    };
  }

  let parsedItems: z.infer<typeof saleItemPayloadSchema>[];
  try {
    const raw: unknown = JSON.parse(parsed.data.itemsJson);
    parsedItems = z
      .array(saleItemPayloadSchema)
      .min(1, 'Agrega al menos un producto a la venta.')
      .parse(raw);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof z.ZodError
          ? (error.issues[0]?.message ?? 'Revisa las líneas de venta.')
          : 'Formato inválido en las líneas de venta.',
    };
  }

  try {
    const exchangeRateService = createExchangeRateService();
    const rateResult = await exchangeRateService.getActiveRate();

    const saleDate = parsed.data.saleDate
      ? new Date(`${parsed.data.saleDate}T12:00:00`)
      : new Date();

    const saleService = createSaleService();
    await saleService.recordSale({
      saleDate: Number.isNaN(saleDate.getTime()) ? new Date() : saleDate,
      channel: parsed.data.channel,
      paymentMethod: parsed.data.paymentMethod,
      currency: parsed.data.currency,
      exchangeRateUsed: rateResult.snapshot.sellRate,
      customerName: parsed.data.customerName || null,
      paymentReference: parsed.data.paymentReference || null,
      notes: parsed.data.notes || null,
      createdByUserId: session.user.id,
      items: parsedItems.map((item) => ({
        ...item,
        vatRateBps: STANDARD_CR_VAT_BPS,
      })),
    });

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    if (
      error instanceof SaleInsufficientStockError ||
      error instanceof SaleProductNotFoundError
    ) {
      return { ok: false, error: error.message };
    }
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'No fue posible registrar la venta.',
    };
  }
}
