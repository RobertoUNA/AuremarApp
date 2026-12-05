import { z } from 'zod';
import {
  convertMoney,
  extractVatFromGross,
  normalizeExchangeRate,
  STANDARD_CR_VAT_BPS,
  toMinorUnits,
} from '@/core/money';
import {
  DrizzleSaleRepository,
  type ResolvedSaleLinePersistence,
  type SaleRepository,
} from './repository';
import type { DateRangeFilter, RecordSaleInput, SaleRecord, SalesSummary } from './types';

const saleItemInputSchema = z.object({
  productId: z.string().uuid('Selecciona un producto válido.'),
  quantity: z.coerce.number().int().min(1, 'La cantidad vendida debe ser al menos 1.'),
  unitPriceGrossMajor: z.union([z.string().trim().min(1), z.number().finite().positive()]),
  vatRateBps: z.number().int().min(0).max(10_000).default(STANDARD_CR_VAT_BPS),
});

const recordSaleSchema = z.object({
  saleDate: z.date().optional(),
  channel: z.enum(['instagram', 'whatsapp', 'in_person', 'fair', 'web']).default('whatsapp'),
  paymentMethod: z
    .enum(['sinpe_movil', 'bank_transfer', 'cash', 'card'])
    .default('sinpe_movil'),
  paymentReference: z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  customerName: z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  exchangeRateUsed: z.union([z.string().trim().min(1), z.number().finite().positive()]),
  items: z.array(saleItemInputSchema).min(1, 'Agrega al menos un producto a la venta.'),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  createdByUserId: z.string().trim().min(1).nullable().optional(),
});

export class SaleService {
  constructor(private readonly repository: SaleRepository = new DrizzleSaleRepository()) {}

  async recordSale(input: RecordSaleInput): Promise<SaleRecord> {
    const parsed = recordSaleSchema.parse(input);
    const { formatted: frozenRate } = normalizeExchangeRate(parsed.exchangeRateUsed);

    let subtotalNetOriginalMinor = 0n;
    let vatOriginalMinor = 0n;
    let totalGrossOriginalMinor = 0n;

    const resolvedItems: ResolvedSaleLinePersistence[] = parsed.items.map((line) => {
      const unitGrossMinor = toMinorUnits(line.unitPriceGrossMajor, parsed.currency);
      if (unitGrossMinor <= 0n) {
        throw new Error('El precio unitario de venta debe ser mayor que cero.');
      }

      const lineGrossOriginalMinor = unitGrossMinor * BigInt(line.quantity);
      const vatBreakdown = extractVatFromGross(
        lineGrossOriginalMinor,
        parsed.currency,
        line.vatRateBps,
      );
      const lineGrossCrcMinor = convertMoney(
        lineGrossOriginalMinor,
        parsed.currency,
        'CRC',
        frozenRate,
      );

      subtotalNetOriginalMinor += vatBreakdown.netMinor;
      vatOriginalMinor += vatBreakdown.vatMinor;
      totalGrossOriginalMinor += vatBreakdown.grossMinor;

      return {
        productId: line.productId,
        quantity: line.quantity,
        unitPriceGrossOriginalMinor: unitGrossMinor,
        vatRateBps: line.vatRateBps,
        lineNetOriginalMinor: vatBreakdown.netMinor,
        lineVatOriginalMinor: vatBreakdown.vatMinor,
        lineGrossOriginalMinor: vatBreakdown.grossMinor,
        lineGrossCrcMinor,
      };
    });

    const totalGrossCrcMinor = convertMoney(
      totalGrossOriginalMinor,
      parsed.currency,
      'CRC',
      frozenRate,
    );
    const subtotalNetCrcMinor = convertMoney(
      subtotalNetOriginalMinor,
      parsed.currency,
      'CRC',
      frozenRate,
    );
    // Preserve exact CRC invariant: subtotalNetCrcMinor + vatCrcMinor === totalGrossCrcMinor
    const vatCrcMinor = totalGrossCrcMinor - subtotalNetCrcMinor;

    return this.repository.recordSale({
      saleDate: parsed.saleDate ?? new Date(),
      channel: parsed.channel,
      paymentMethod: parsed.paymentMethod,
      paymentReference: parsed.paymentReference ?? null,
      customerName: parsed.customerName ?? null,
      currency: parsed.currency,
      exchangeRateUsed: frozenRate,
      subtotalNetOriginalMinor,
      vatOriginalMinor,
      totalGrossOriginalMinor,
      subtotalNetCrcMinor,
      vatCrcMinor,
      totalGrossCrcMinor,
      notes: parsed.notes ?? null,
      createdByUserId: parsed.createdByUserId ?? null,
      items: resolvedItems,
    });
  }

  async listSales(limit: number = 50): Promise<SaleRecord[]> {
    return this.repository.listSales(limit);
  }

  async getSummary(range?: DateRangeFilter): Promise<SalesSummary> {
    return this.repository.getSummary(range);
  }
}

export function createSaleService(repository?: SaleRepository): SaleService {
  return new SaleService(repository);
}
