import { z } from 'zod';
import {
  convertMoney,
  extractVatFromGross,
  normalizeExchangeRate,
  toMinorUnits,
} from '@/core/money';
import {
  DrizzlePurchaseRepository,
  type PurchaseRepository,
  type ResolvedPurchaseLinePersistence,
} from './repository';
import type { PurchaseRecord, PurchasesSummary, RecordPurchaseInput } from './types';
import { DuplicateInvoiceError } from './types';

const purchaseItemInputSchema = z.object({
  productId: z.string().uuid('Selecciona un producto válido.'),
  quantity: z.coerce.number().int().min(1, 'La cantidad comprada debe ser al menos 1.'),
  finalUnitCostMajor: z.union([z.string().trim().min(1), z.number().finite().positive()]),
});

const recordPurchaseSchema = z.object({
  purchaseDate: z.date().optional(),
  currency: z.enum(['CRC', 'USD']).default('CRC'),
  exchangeRateUsed: z.union([z.string().trim().min(1), z.number().finite().positive()]),
  items: z
    .array(purchaseItemInputSchema)
    .min(1, 'Agrega al menos un producto a la compra.'),
  taxRateInformativeBps: z.number().int().min(0).max(10_000).nullable().optional(),
  sourceDocumentRef: z
    .string()
    .trim()
    .max(120)
    .transform((val) => (val ? val.replace(/\s+/g, ' ') : null))
    .nullable()
    .optional(),
  sourceChannel: z.enum(['manual', 'excel', 'xml_hacienda', 'ocr']).default('manual'),
  supplierId: z.string().trim().nullable().optional(),
  notes: z
    .string()
    .trim()
    .max(500)
    .transform((val) => (val ? val : null))
    .nullable()
    .optional(),
  rawMetadata: z.unknown().optional(),
  createdByUserId: z.string().trim().min(1).nullable().optional(),
});

export class PurchaseService {
  constructor(private readonly repository: PurchaseRepository = new DrizzlePurchaseRepository()) {}

  async recordPurchase(input: RecordPurchaseInput): Promise<PurchaseRecord> {
    const parsed = recordPurchaseSchema.parse(input);
    if (parsed.sourceDocumentRef && (await this.repository.invoiceRefExists(parsed.sourceDocumentRef))) {
      throw new DuplicateInvoiceError(parsed.sourceDocumentRef);
    }
    const { formatted: frozenRate } = normalizeExchangeRate(parsed.exchangeRateUsed);

    let totalPaidOriginalMinor = 0n;
    let totalPaidCrcMinor = 0n;

    const resolvedItems: ResolvedPurchaseLinePersistence[] = parsed.items.map((line) => {
      const unitOriginal = toMinorUnits(line.finalUnitCostMajor, parsed.currency);
      if (unitOriginal <= 0n) {
        throw new Error('El costo unitario final debe ser mayor que cero.');
      }

      const unitCrc = convertMoney(unitOriginal, parsed.currency, 'CRC', frozenRate);
      const lineOriginal = unitOriginal * BigInt(line.quantity);
      const lineCrc = convertMoney(lineOriginal, parsed.currency, 'CRC', frozenRate);

      totalPaidOriginalMinor += lineOriginal;
      totalPaidCrcMinor += lineCrc;

      return {
        productId: line.productId,
        quantity: line.quantity,
        finalUnitCostOriginalMinor: unitOriginal,
        finalUnitCostCrcMinor: unitCrc,
        lineTotalOriginalMinor: lineOriginal,
        lineTotalCrcMinor: lineCrc,
      };
    });

    const taxRateBps = parsed.taxRateInformativeBps ?? null;
    const taxAmountInformativeMinor =
      taxRateBps !== null && taxRateBps > 0
        ? extractVatFromGross(totalPaidOriginalMinor, parsed.currency, taxRateBps).vatMinor
        : taxRateBps === 0
          ? 0n
          : null;

    return this.repository.recordPurchase({
      purchaseDate: parsed.purchaseDate ?? new Date(),
      currency: parsed.currency,
      exchangeRateUsed: frozenRate,
      totalPaidOriginalMinor,
      totalPaidCrcMinor,
      taxRateInformativeBps: taxRateBps,
      taxAmountInformativeMinor,
      sourceDocumentRef: parsed.sourceDocumentRef ?? null,
      sourceChannel: parsed.sourceChannel,
      supplierId: parsed.supplierId ?? null,
      notes: parsed.notes ?? null,
      rawMetadata: parsed.rawMetadata ?? null,
      createdByUserId: parsed.createdByUserId ?? null,
      items: resolvedItems,
    });
  }

  async listPurchases(limit: number = 50): Promise<PurchaseRecord[]> {
    return this.repository.listPurchases(limit);
  }

  async getSummary(): Promise<PurchasesSummary> {
    return this.repository.getSummary();
  }
}

export function createPurchaseService(repository?: PurchaseRepository): PurchaseService {
  return new PurchaseService(repository);
}
