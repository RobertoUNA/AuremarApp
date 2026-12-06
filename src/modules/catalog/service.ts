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
import { generateProductSku } from './sku';
import {
  DuplicateBarcodeError,
  DuplicateSkuError,
  DuplicateTaxonomyCodeError,
  ProductInUseError,
  ProductNotFoundError,
  TaxonomyNotFoundError,
  type CatalogTaxonomyRecord,
  type CreateProductInput,
  type CreateTaxonomyInput,
  type ListProductsFilter,
  type PriceInputMode,
  type ProductRecord,
  type SeedTaxonomyInput,
  type TaxonomyGroupKey,
  type UpdateProductInput,
} from './types';

const taxonomyCodeSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => /^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(val), {
    message: 'El código debe tener entre 2 y 32 caracteres alfanuméricos sin espacios.',
  });

const createTaxonomySchema = z.object({
  groupKey: z.enum(['collection', 'product_type', 'brand']),
  code: taxonomyCodeSchema,
  label: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres.').max(64),
  description: z.string().trim().max(240).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
});

const optionalSkuSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine((val) => val === '' || /^[A-Z0-9][A-Z0-9-_]{1,31}$/.test(val), {
    message: 'El SKU debe tener entre 2 y 32 caracteres alfanuméricos (guiones o guion bajo).',
  })
  .transform((val) => (val ? val : null))
  .nullable()
  .optional();

const baseProductSchema = z.object({
  sku: optionalSkuSchema,
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres.'),
  barcode: z
    .string()
    .trim()
    .transform((val) => val.replace(/[\s-]/g, ''))
    .refine((val) => val === '' || /^(\d{8,14})$/.test(val), {
      message: 'El código de barras debe tener entre 8 y 14 dígitos.',
    })
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  brand: z
    .string()
    .trim()
    .max(80)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  description: z.string().trim().max(500).nullable().optional(),
  categoryCode: z
    .string()
    .trim()
    .min(1, 'Selecciona una línea o categoría.')
    .transform((val) => val.toUpperCase()),
  productTypeCode: z
    .string()
    .trim()
    .transform((val) => (val ? val.toUpperCase() : null))
    .nullable()
    .optional(),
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
    let resolvedSku = parsed.sku;
    if (!resolvedSku) {
      const existingProducts = await this.repository.list();
      const taken = new Set(existingProducts.map((item) => item.sku.toUpperCase()));
      resolvedSku = generateProductSku(parsed.name, taken, parsed.barcode);
    } else {
      const existingWithSku = await this.repository.findBySku(resolvedSku);
      if (existingWithSku) {
        throw new DuplicateSkuError(resolvedSku);
      }
    }
    if (parsed.barcode) {
      const existingWithBarcode = await this.repository.findByBarcode(parsed.barcode);
      if (existingWithBarcode) {
        throw new DuplicateBarcodeError(parsed.barcode);
      }
    }

    const breakdown = computeProductVatBreakdown({
      priceMajor: parsed.priceMajor,
      currency: parsed.currency,
      priceInputMode: parsed.priceInputMode,
      vatRateBps: parsed.vatRateBps,
    });

    return this.repository.create(
      {
        sku: resolvedSku,
        name: parsed.name,
        barcode: parsed.barcode ?? null,
        brand: parsed.brand ?? null,
        description: parsed.description ?? null,
        categoryCode: parsed.categoryCode,
        productTypeCode: parsed.productTypeCode ?? null,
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

    const resolvedSku = parsed.sku || existing.sku;
    const existingWithSku = await this.repository.findBySku(resolvedSku);
    if (existingWithSku && existingWithSku.id !== parsed.id) {
      throw new DuplicateSkuError(resolvedSku);
    }
    if (parsed.barcode) {
      const existingWithBarcode = await this.repository.findByBarcode(parsed.barcode);
      if (existingWithBarcode && existingWithBarcode.id !== parsed.id) {
        throw new DuplicateBarcodeError(parsed.barcode);
      }
    }

    const breakdown = computeProductVatBreakdown({
      priceMajor: parsed.priceMajor,
      currency: parsed.currency,
      priceInputMode: parsed.priceInputMode,
      vatRateBps: parsed.vatRateBps,
    });

    const updated = await this.repository.update(parsed.id, {
      sku: resolvedSku,
      name: parsed.name,
      barcode: parsed.barcode ?? null,
      brand: parsed.brand ?? null,
      description: parsed.description ?? null,
      categoryCode: parsed.categoryCode,
      productTypeCode: parsed.productTypeCode ?? null,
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

  async deleteProduct(id: string): Promise<void> {
    const existing = await this.repository.findById(id);
    if (!existing) {
      throw new ProductNotFoundError(id);
    }
    try {
      await this.repository.delete(id);
    } catch (error) {
      if (error instanceof ProductInUseError) {
        throw new ProductInUseError(existing.name);
      }
      throw error;
    }
  }

  async listTaxonomies(
    groupKey?: TaxonomyGroupKey,
    options?: { activeOnly?: boolean },
  ): Promise<CatalogTaxonomyRecord[]> {
    return this.repository.listTaxonomies(groupKey, options);
  }

  async ensureSeedTaxonomies(seeds: readonly SeedTaxonomyInput[]): Promise<void> {
    return this.repository.ensureSeedTaxonomies(seeds);
  }

  async createTaxonomy(input: CreateTaxonomyInput): Promise<CatalogTaxonomyRecord> {
    const parsed = createTaxonomySchema.parse(input);
    const existing = await this.repository.findTaxonomyByCode(parsed.groupKey, parsed.code);
    if (existing) {
      throw new DuplicateTaxonomyCodeError(parsed.groupKey, parsed.code);
    }

    return this.repository.createTaxonomy({
      groupKey: parsed.groupKey,
      code: parsed.code,
      label: parsed.label,
      description: parsed.description ?? null,
      sortOrder: parsed.sortOrder,
    });
  }

  async toggleTaxonomyStatus(id: string, active: boolean): Promise<CatalogTaxonomyRecord> {
    const safeId = z.string().uuid('ID de catálogo inválido.').parse(id);
    const updated = await this.repository.setTaxonomyActive(safeId, active);
    if (!updated) {
      throw new TaxonomyNotFoundError(safeId);
    }
    return updated;
  }
}

export function createCatalogService(repository?: CatalogRepository): CatalogService {
  return new CatalogService(repository);
}
