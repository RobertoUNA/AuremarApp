'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { DuplicateBarcodeError, DuplicateSkuError, TaxonomyNotFoundError } from '@/modules/catalog';
import {
  createIngestionService,
  parseSpreadsheetBuffer,
  ImportBatchNotFoundError,
  ImportBatchStateError,
  ImportNotReadyError,
  type DraftPatch,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type InvoiceHeaderPatch,
  type LineDestination,
} from '@/modules/ingestion';
import { DuplicateInvoiceError } from '@/modules/purchases';

export interface IngestionActionResult {
  readonly ok: boolean;
  readonly error: string | null;
}

export interface UploadIngestionResult extends IngestionActionResult {
  readonly batchId?: string;
}

const EXPENSE_CATEGORIES = [
  'packaging',
  'shipping',
  'marketing',
  'platform',
  'royalties',
  'other',
] as const;

const EXPENSE_PAYMENT_METHODS = ['sinpe_movil', 'bank_transfer', 'cash', 'card', 'other'] as const;

const LINE_DESTINATIONS = ['inventory', 'personal', 'operating_expense'] as const;

const uuidSchema = z.string().uuid('Identificador inválido.');

const draftPatchSchema = z.object({
  sku: z.string().trim().optional(),
  name: z.string().trim().optional(),
  brand: z.string().trim().nullable().optional(),
  presentation: z.string().trim().nullable().optional(),
  collectionCode: z.string().trim().nullable().optional(),
  productTypeCode: z.string().trim().nullable().optional(),
  priceGrossMajor: z.string().trim().nullable().optional(),
});

const invoiceHeaderPatchSchema = z.object({
  invoiceNumber: z.string().trim().min(1, 'El número de factura es obligatorio.').max(120),
  invoiceDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe usar el formato AAAA-MM-DD.'),
  supplierName: z.string().trim().max(160).nullable(),
  currency: z.enum(['CRC', 'USD']),
  exchangeRateUsed: z.string().trim().nullable(),
  declaredTotalMajor: z.string().trim().nullable(),
});

function toMessage(error: unknown, fallback: string): string {
  if (
    error instanceof ImportBatchNotFoundError ||
    error instanceof ImportBatchStateError ||
    error instanceof ImportNotReadyError ||
    error instanceof DuplicateInvoiceError ||
    error instanceof DuplicateSkuError ||
    error instanceof DuplicateBarcodeError ||
    error instanceof TaxonomyNotFoundError
  ) {
    return error.message;
  }
  if (error instanceof z.ZodError) {
    return error.issues[0]?.message ?? fallback;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

function revalidateImports(): void {
  revalidatePath('/admin', 'layout');
}

export async function uploadImportBatchAction(
  _prevState: UploadIngestionResult,
  formData: FormData,
): Promise<UploadIngestionResult> {
  const session = await requireAdminSession();

  const file = formData.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: 'Selecciona un archivo .xlsx o .csv para importar.' };
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parseSpreadsheetBuffer(buffer, file.name);
    if (parsed.fileErrors.length > 0) {
      return { ok: false, error: parsed.fileErrors.join(' ') };
    }
    if (parsed.records.length === 0) {
      return { ok: false, error: 'El archivo no contiene filas de datos.' };
    }

    const service = createIngestionService();
    const result = await service.stageBatch({
      sourceFilename: file.name,
      fileSha256: parsed.fileSha256,
      records: parsed.records,
      createdByUserId: session.user.id,
    });

    if (!result.ok) {
      const preview = result.rowErrors
        .slice(0, 3)
        .map((row) => `Fila ${row.rowNumber} (${row.field}): ${row.message}`)
        .join(' ');
      const extra =
        result.rowErrors.length > 3 ? ` (+${result.rowErrors.length - 3} más)` : '';
      return { ok: false, error: `Revisa el archivo. ${preview}${extra}` };
    }

    revalidateImports();
    return { ok: true, error: null, batchId: result.batch.id };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible leer el archivo.') };
  }
}

export async function assignImportProductAction(
  batchId: string,
  lineId: string,
  productId: string,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = z
    .object({ batchId: uuidSchema, lineId: uuidSchema, productId: uuidSchema })
    .safeParse({ batchId, lineId, productId });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.assignProduct(parsed.data.batchId, parsed.data.lineId, parsed.data.productId);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible asignar el producto.') };
  }
}

export async function saveImportDraftAction(
  batchId: string,
  lineId: string,
  patch: DraftPatch,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const ids = z.object({ batchId: uuidSchema, lineId: uuidSchema }).safeParse({ batchId, lineId });
  if (!ids.success) {
    return { ok: false, error: ids.error.issues[0]?.message ?? 'Datos inválidos.' };
  }
  const parsedPatch = draftPatchSchema.safeParse(patch);
  if (!parsedPatch.success) {
    return { ok: false, error: parsedPatch.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.setNewProductDraft(ids.data.batchId, ids.data.lineId, parsedPatch.data);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible guardar el producto nuevo.') };
  }
}

export async function setImportDestinationAction(
  batchId: string,
  lineId: string,
  destination: LineDestination,
  options: { expenseCategory?: ExpenseCategory; paymentMethod?: ExpensePaymentMethod } = {},
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = z
    .object({
      batchId: uuidSchema,
      lineId: uuidSchema,
      destination: z.enum(LINE_DESTINATIONS),
      expenseCategory: z.enum(EXPENSE_CATEGORIES).optional(),
      paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).optional(),
    })
    .safeParse({ batchId, lineId, destination, ...options });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.setLineDestination(parsed.data.batchId, parsed.data.lineId, parsed.data.destination, {
      expenseCategory: parsed.data.expenseCategory,
      paymentMethod: parsed.data.paymentMethod,
    });
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible cambiar el destino de la línea.') };
  }
}

export async function acknowledgeImportAlertAction(
  batchId: string,
  lineId: string,
  acknowledged: boolean,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = z
    .object({ batchId: uuidSchema, lineId: uuidSchema, acknowledged: z.boolean() })
    .safeParse({ batchId, lineId, acknowledged });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.acknowledgeAlert(parsed.data.batchId, parsed.data.lineId, parsed.data.acknowledged);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible actualizar la alerta de precio.') };
  }
}

export async function setImportInvoiceExcludedAction(
  batchId: string,
  invoiceId: string,
  excluded: boolean,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = z
    .object({ batchId: uuidSchema, invoiceId: uuidSchema, excluded: z.boolean() })
    .safeParse({ batchId, invoiceId, excluded });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.setInvoiceExcluded(parsed.data.batchId, parsed.data.invoiceId, parsed.data.excluded);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible actualizar la factura.') };
  }
}

export async function updateImportInvoiceHeaderAction(
  batchId: string,
  invoiceId: string,
  patch: InvoiceHeaderPatch,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const ids = z.object({ batchId: uuidSchema, invoiceId: uuidSchema }).safeParse({ batchId, invoiceId });
  if (!ids.success) {
    return { ok: false, error: ids.error.issues[0]?.message ?? 'Datos inválidos.' };
  }
  const parsedPatch = invoiceHeaderPatchSchema.safeParse(patch);
  if (!parsedPatch.success) {
    return { ok: false, error: parsedPatch.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.updateInvoiceHeader(ids.data.batchId, ids.data.invoiceId, parsedPatch.data);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible actualizar la cabecera.') };
  }
}

export async function resetImportLineAction(
  batchId: string,
  lineId: string,
): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = z
    .object({ batchId: uuidSchema, lineId: uuidSchema })
    .safeParse({ batchId, lineId });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  }

  try {
    const service = createIngestionService();
    await service.resetLine(parsed.data.batchId, parsed.data.lineId);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible revertir la línea.') };
  }
}

export async function confirmImportBatchAction(batchId: string): Promise<IngestionActionResult> {
  const session = await requireAdminSession();
  const parsed = uuidSchema.safeParse(batchId);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Lote inválido.' };
  }

  try {
    const service = createIngestionService();
    await service.confirmBatch(parsed.data, session.user.id);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible confirmar el lote.') };
  }
}

export async function discardImportBatchAction(batchId: string): Promise<IngestionActionResult> {
  await requireAdminSession();
  const parsed = uuidSchema.safeParse(batchId);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Lote inválido.' };
  }

  try {
    const service = createIngestionService();
    await service.discardBatch(parsed.data);
    revalidateImports();
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: toMessage(error, 'No fue posible descartar el lote.') };
  }
}
