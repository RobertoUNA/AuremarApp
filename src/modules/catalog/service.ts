import { z } from 'zod';
import {
  calculateVatFromNet,
  extractVatFromGross,
  STANDARD_CR_VAT_BPS,
  toMinorUnits,
  type CurrencyCode,
  type MajorAmountInput,
  type VatBreakdown,
} from '@/core/money';
import { DrizzleCatalogRepository, type CatalogRepository } from './repository';
import {
  DuplicateSkuError,
  ProductNotFoundError,
  type CreateProductInput,
  type ListProductsFilter,
  type PriceInputMode,
  type ProductRecord,
  type UpdateProductInput,
} from './types';

const skuSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => /^[A-Z0-9][A-Z0-9-_]{1,31}$/.test(val), {
    message: 'El SKU debe tener entre 2 y 32 caracteres alfanuméricos (guiones o guion bajo).',
  });

const baseProductSchema = z.object({
  sku: skuSchema,
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres.'),
  description: z.string().trim().max(500).nullable().optional(),
  categoryCode: z
    .string()
    .trim()
    .min(1, 'Selecciona una línea o categoría.')
    .transform((val) => val.toUpperCase()),
  presentation: z.string().trim().max(80).nullable().optional(),
  imageUrl: z
    .string()
    .trim()
    .url('La URL de imagen no es válida.')
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  priceMajor: z.union([z.string().trim().min(1), z.number().finite().nonnegative()]),
  priceInputMode: z.enum(['gross_vat_included', 'net_plus_vat']).default('gross_vat_included'),
  vatRateBps: z.number().int().min(0).max(10_000).default(STANDARD_CR_VAT_BPS),
  minStockAlert: z.coerce.number().int().min(0).max(100_000).default(5),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  published: z.boolean().default(false),
});

const createProductSchema = baseProductSchema.extend({
  initialStock: z.coerce.number().int().min(0).max(1_000_000).default(0),
  createdByUserId: z.string().trim().min(1).nullable().optional(),
});

const updateProductSchema = baseProductSchema.extend({
  id: z.string().uuid('ID de producto inválido.'),
});

function computeProductVatBreakdown(params: {
  priceMajor: MajorAmountInput;
  currency: CurrencyCode;
  priceInputMode: PriceInputMode;
  vatRateBps: number;
}): VatBreakdown {
  const inputMinor = toMinorUnits(params.priceMajor, params.currency);
  if (inputMinor < 0n) {
    throw new Error('El precio de venta no puede ser negativo.');
  }

  return params.priceInputMode === 'gross_vat_included'
    ? extractVatFromGross(inputMinor, params.currency, params.vatRateBps)
    : calculateVatFromNet(inputMinor, params.currency, params.vatRateBps);
}

export class CatalogService {
  constructor(private readonly repository: CatalogRepository = new DrizzleCatalogRepository()) {}

  async listProducts(filter?: ListProductsFilter): Promise<ProductRecord[]> {
    return this.repository.list(filter);
  }

  async listStorefrontCatalog(): Promise<ProductRecord[]> {
    return this.repository.list({
      status: 'active',
      publishedOnly: true,
      inStockOnly: true,
    });
  }

  async getProductById(id: string): Promise<ProductRecord | null> {
    return this.repository.findById(id);
  }

  async createProduct(input: CreateProductInput): Promise<ProductRecord> {
    const parsed = createProductSchema.parse(input);
    const existingWithSku = await this.repository.findBySku(parsed.sku);
    if (existingWithSku) {
      throw new DuplicateSkuError(parsed.sku);
    }

    const breakdown = computeProductVatBreakdown({
      priceMajor: parsed.priceMajor,
      currency: parsed.currency,
      priceInputMode: parsed.priceInputMode,
      vatRateBps: parsed.vatRateBps,
    });

    return this.repository.create(
      {
        sku: parsed.sku,
        name: parsed.name,
        description: parsed.description ?? null,
        categoryCode: parsed.categoryCode,
        presentation: parsed.presentation ?? null,
        imageUrl: parsed.imageUrl ?? null,
        currency: parsed.currency,
        priceNetMinor: breakdown.netMinor,
        vatRateBps: breakdown.rateBps,
        priceVatMinor: breakdown.vatMinor,
        priceGrossMinor: breakdown.grossMinor,
        stockQuantity: parsed.initialStock,
        minStockAlert: parsed.minStockAlert,
        status: parsed.status,
        published: parsed.published,
      },
      parsed.initialStock > 0
        ? {
            quantity: parsed.initialStock,
            reason: 'Inventario inicial de creación',
            createdByUserId: parsed.createdByUserId ?? null,
          }
        : undefined,
    );
  }

  async updateProduct(input: UpdateProductInput): Promise<ProductRecord> {
    const parsed = updateProductSchema.parse(input);
    const existing = await this.repository.findById(parsed.id);
    if (!existing) {
      throw new ProductNotFoundError(parsed.id);
    }

    const existingWithSku = await this.repository.findBySku(parsed.sku);
    if (existingWithSku && existingWithSku.id !== parsed.id) {
      throw new DuplicateSkuError(parsed.sku);
    }

    const breakdown = computeProductVatBreakdown({
      priceMajor: parsed.priceMajor,
      currency: parsed.currency,
      priceInputMode: parsed.priceInputMode,
      vatRateBps: parsed.vatRateBps,
    });

    const updated = await this.repository.update(parsed.id, {
      sku: parsed.sku,
      name: parsed.name,
      description: parsed.description ?? null,
      categoryCode: parsed.categoryCode,
      presentation: parsed.presentation ?? null,
      imageUrl: parsed.imageUrl ?? null,
      currency: parsed.currency,
      priceNetMinor: breakdown.netMinor,
      vatRateBps: breakdown.rateBps,
      priceVatMinor: breakdown.vatMinor,
      priceGrossMinor: breakdown.grossMinor,
      minStockAlert: parsed.minStockAlert,
      status: parsed.status,
      published: parsed.published,
    });

    if (!updated) {
      throw new ProductNotFoundError(parsed.id);
    }

    return updated;
  }
}

export function createCatalogService(repository?: CatalogRepository): CatalogService {
  return new CatalogService(repository);
}
