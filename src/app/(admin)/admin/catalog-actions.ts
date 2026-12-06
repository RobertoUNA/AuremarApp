'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdminSession } from '@/core/auth/session';
import { STANDARD_CR_VAT_BPS } from '@/core/money';
import {
  createCatalogService,
  DuplicateBarcodeError,
  DuplicateSkuError,
  DuplicateTaxonomyCodeError,
  ProductInUseError,
  ProductNotFoundError,
  TaxonomyNotFoundError,
} from '@/modules/catalog';
import {
  createInventoryService,
  InsufficientStockError,
  NoStockChangeError,
} from '@/modules/inventory';
import {
  toCatalogTaxonomyDto,
  toInventoryMovementDto,
  type CatalogTaxonomyDto,
  type InventoryMovementDto,
} from './catalog-dto';

export interface FormActionResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly completedAt?: number;
}

const saveProductFormSchema = z.object({
  id: z.string().trim().optional(),
  sku: z.string().trim().optional(),
  name: z.string().trim().min(2, 'Ingresa el nombre del producto.'),
  barcode: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  categoryCode: z.string().trim().min(1, 'Selecciona una línea.'),
  productTypeCode: z.string().trim().optional(),
  presentation: z.string().trim().optional(),
  description: z.string().trim().optional(),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  priceMajor: z.string().trim().min(1, 'Ingresa el precio de venta.'),
  priceInputMode: z.enum(['gross_vat_included', 'net_plus_vat']).default('gross_vat_included'),
  initialStock: z.coerce.number().int().min(0).default(0),
  minStockAlert: z.coerce.number().int().min(0).default(5),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  published: z.boolean().default(false),
});

const adjustStockFormSchema = z.object({
  productId: z.string().uuid('Producto inválido.'),
  mode: z.enum(['manual_in', 'sample_gift', 'shrinkage', 'recount_adjustment']),
  quantity: z.coerce.number().int('Ingresa una cantidad entera válida.'),
  reason: z.string().trim().min(3, 'Describe brevemente el motivo del movimiento.'),
});

const createTaxonomyFormSchema = z.object({
  groupKey: z.enum(['collection', 'product_type', 'brand']),
  code: z.string().trim().min(2, 'El código debe tener al menos 2 caracteres.'),
  label: z.string().trim().min(2, 'El nombre visible debe tener al menos 2 caracteres.'),
  description: z.string().trim().optional(),
});

function formatActionError(error: unknown, fallback: string): string {
  if (
    error instanceof DuplicateSkuError ||
    error instanceof DuplicateBarcodeError ||
    error instanceof DuplicateTaxonomyCodeError ||
    error instanceof ProductInUseError ||
    error instanceof ProductNotFoundError ||
    error instanceof TaxonomyNotFoundError ||
    error instanceof InsufficientStockError ||
    error instanceof NoStockChangeError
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

export async function saveProductAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  const session = await requireAdminSession();

  const parsed = saveProductFormSchema.safeParse({
    id: formData.get('id') ? String(formData.get('id')) : undefined,
    sku: formData.get('sku') ? String(formData.get('sku')) : undefined,
    name: formData.get('name'),
    barcode: formData.get('barcode') ? String(formData.get('barcode')) : undefined,
    brand: formData.get('brand') ? String(formData.get('brand')) : undefined,
    categoryCode: formData.get('categoryCode'),
    productTypeCode: formData.get('productTypeCode')
      ? String(formData.get('productTypeCode'))
      : undefined,
    presentation: formData.get('presentation') ? String(formData.get('presentation')) : undefined,
    description: formData.get('description') ? String(formData.get('description')) : undefined,
    currency: formData.get('currency') ?? 'CRC',
    priceMajor: formData.get('priceMajor'),
    priceInputMode: formData.get('priceInputMode') ?? 'gross_vat_included',
    initialStock: formData.get('initialStock') ?? '0',
    minStockAlert: formData.get('minStockAlert') ?? '5',
    status: formData.get('status') ?? 'active',
    published: formData.get('published') === 'on',
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos del producto.',
    };
  }

  try {
    const catalogService = createCatalogService();

    if (parsed.data.id) {
      await catalogService.updateProduct({
        id: parsed.data.id,
        sku: parsed.data.sku,
        name: parsed.data.name,
        barcode: parsed.data.barcode || null,
        brand: parsed.data.brand || null,
        categoryCode: parsed.data.categoryCode,
        productTypeCode: parsed.data.productTypeCode || null,
        presentation: parsed.data.presentation || null,
        description: parsed.data.description || null,
        currency: parsed.data.currency,
        priceMajor: parsed.data.priceMajor,
        priceInputMode: parsed.data.priceInputMode,
        vatRateBps: STANDARD_CR_VAT_BPS,
        minStockAlert: parsed.data.minStockAlert,
        status: parsed.data.status,
        published: parsed.data.published,
      });
    } else {
      await catalogService.createProduct({
        sku: parsed.data.sku,
        name: parsed.data.name,
        barcode: parsed.data.barcode || null,
        brand: parsed.data.brand || null,
        categoryCode: parsed.data.categoryCode,
        productTypeCode: parsed.data.productTypeCode || null,
        presentation: parsed.data.presentation || null,
        description: parsed.data.description || null,
        currency: parsed.data.currency,
        priceMajor: parsed.data.priceMajor,
        priceInputMode: parsed.data.priceInputMode,
        vatRateBps: STANDARD_CR_VAT_BPS,
        initialStock: parsed.data.initialStock,
        minStockAlert: parsed.data.minStockAlert,
        status: parsed.data.status,
        published: parsed.data.published,
        createdByUserId: session.user.id,
      });
    }

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    return {
      ok: false,
      error: formatActionError(error, 'No fue posible guardar el producto.'),
    };
  }
}

export async function deleteProductAction(productId: string): Promise<FormActionResult> {
  await requireAdminSession();

  const parsed = z.string().uuid('Producto inválido.').safeParse(productId);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Producto inválido.' };
  }

  try {
    const catalogService = createCatalogService();
    await catalogService.deleteProduct(parsed.data);
    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    return {
      ok: false,
      error: formatActionError(error, 'No fue posible eliminar el producto.'),
    };
  }
}

export async function adjustProductStockAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  const session = await requireAdminSession();

  const parsed = adjustStockFormSchema.safeParse({
    productId: formData.get('productId'),
    mode: formData.get('mode'),
    quantity: formData.get('quantity'),
    reason: formData.get('reason'),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos del ajuste de stock.',
    };
  }

  try {
    const inventoryService = createInventoryService();
    await inventoryService.recordManualAdjustment({
      productId: parsed.data.productId,
      mode: parsed.data.mode,
      quantity: parsed.data.quantity,
      reason: parsed.data.reason,
      userId: session.user.id,
    });

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    return {
      ok: false,
      error: formatActionError(error, 'No fue posible ajustar las existencias.'),
    };
  }
}

export async function getProductMovementsAction(
  productId: string,
): Promise<InventoryMovementDto[]> {
  await requireAdminSession();
  const safeId = z.string().uuid().parse(productId);
  const inventoryService = createInventoryService();
  const movements = await inventoryService.listProductMovements(safeId, 25);
  return movements.map(toInventoryMovementDto);
}

export async function createTaxonomyAction(
  _prevState: FormActionResult,
  formData: FormData,
): Promise<FormActionResult> {
  await requireAdminSession();

  const parsed = createTaxonomyFormSchema.safeParse({
    groupKey: formData.get('groupKey'),
    code: formData.get('code'),
    label: formData.get('label'),
    description: formData.get('description') ? String(formData.get('description')) : undefined,
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Revisa los datos del catálogo.',
    };
  }

  try {
    const catalogService = createCatalogService();
    await catalogService.createTaxonomy({
      groupKey: parsed.data.groupKey,
      code: parsed.data.code,
      label: parsed.data.label,
      description: parsed.data.description || null,
    });

    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, completedAt: Date.now() };
  } catch (error) {
    return {
      ok: false,
      error: formatActionError(error, 'No fue posible crear el registro de catálogo.'),
    };
  }
}

export async function toggleTaxonomyAction(formData: FormData): Promise<void> {
  await requireAdminSession();
  const id = z.string().uuid().parse(formData.get('id'));
  const nextActive = formData.get('nextActive') === 'true';

  const catalogService = createCatalogService();
  await catalogService.toggleTaxonomyStatus(id, nextActive);
  revalidatePath('/admin', 'layout');
}

export interface CreateBrandActionResult {
  readonly ok: boolean;
  readonly error: string | null;
  readonly brand?: CatalogTaxonomyDto;
}

function buildBrandCode(label: string): string {
  const normalized = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return normalized.length >= 2 ? normalized : `MARCA_${normalized || '01'}`;
}

/**
 * Crea una marca en el catálogo maestro desde cualquier formulario (producto o importación)
 * sin sacar al usuario de la pantalla actual. Si ya existe, la devuelve para seleccionarla.
 */
export async function createBrandAction(rawLabel: string): Promise<CreateBrandActionResult> {
  await requireAdminSession();

  const label = rawLabel.trim();
  if (label.length < 2 || label.length > 64) {
    return { ok: false, error: 'Ingresa un nombre de marca entre 2 y 64 caracteres.' };
  }

  const code = buildBrandCode(label);

  try {
    const catalogService = createCatalogService();
    const existingList = await catalogService.listTaxonomies('brand', { activeOnly: false });
    const existing = existingList.find(
      (item) => item.code === code || item.label.toLowerCase() === label.toLowerCase(),
    );
    if (existing) {
      if (!existing.active) {
        const reactivated = await catalogService.toggleTaxonomyStatus(existing.id, true);
        revalidatePath('/admin', 'layout');
        return { ok: true, error: null, brand: toCatalogTaxonomyDto(reactivated) };
      }
      return { ok: true, error: null, brand: toCatalogTaxonomyDto(existing) };
    }

    const created = await catalogService.createTaxonomy({
      groupKey: 'brand',
      code,
      label,
      description: null,
    });
    revalidatePath('/admin', 'layout');
    return { ok: true, error: null, brand: toCatalogTaxonomyDto(created) };
  } catch (error) {
    return {
      ok: false,
      error: formatActionError(error, 'No fue posible agregar la marca al catálogo.'),
    };
  }
}
