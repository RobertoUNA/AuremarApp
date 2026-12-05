import { convertMoney, minorToMajorString, type MinorUnits } from '@/core/money';
import { CatalogService, DrizzleCatalogRepository } from '@/modules/catalog';
import { createExchangeRateService } from '@/modules/exchange-rate';
import { DuplicateInvoiceError } from '@/modules/purchases/types';
import { matchProduct, type MatchResult } from './domain/match';
import { normalizeInvoiceNumber, normalizeText, parseDecimal } from './domain/normalize';
import { computePriceAlert } from './domain/price-alert';
import { batchReadiness, type BatchReadiness } from './domain/resolution';
import {
  buildStaging,
  suggestSku,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type LineDestination,
  type NewProductDraft,
  type RowError,
  type StagingIssue,
  type StagingProduct,
} from './domain/staging';
import type { RawRecord } from './domain/template';
import { DrizzleImportRepository } from './repository';
import {
  ImportBatchNotFoundError,
  ImportBatchStateError,
  ImportNotReadyError,
  type ImportBatchSummary,
  type ImportBatchView,
  type ImportInvoiceView,
  type ImportLineView,
  type ImportRepository,
} from './types';
import { DrizzleUnitOfWork, type UnitOfWork } from './unit-of-work';

export const MAX_IMPORT_ROWS = 2000;

const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'packaging',
  'shipping',
  'marketing',
  'platform',
  'royalties',
  'other',
];

export interface IngestionServiceDeps {
  readonly repository: ImportRepository;
  readonly catalog: CatalogService;
  readonly unitOfWork: UnitOfWork;
  /** Tipo de cambio vigente CRC por USD, o null si no hay. */
  readonly getUsdRate: () => Promise<string | null>;
}

export interface StageBatchInput {
  readonly sourceFilename: string;
  readonly fileSha256: string;
  readonly records: readonly RawRecord[];
  readonly createdByUserId?: string | null;
}

export type StageBatchResult =
  | { readonly ok: true; readonly batch: ImportBatchView; readonly duplicateFile: boolean }
  | { readonly ok: false; readonly rowErrors: readonly RowError[] };

export interface DraftPatch {
  readonly sku?: string;
  readonly name?: string;
  readonly brand?: string | null;
  readonly presentation?: string | null;
  readonly collectionCode?: string | null;
  readonly productTypeCode?: string | null;
  /** Precio de venta con IVA; null o vacío = pendiente de precio (borrador). */
  readonly priceGrossMajor?: string | null;
}

export interface LineContext {
  readonly batch: ImportBatchView;
  readonly invoice: ImportInvoiceView;
  readonly line: ImportLineView;
}

function cellText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = value instanceof Date ? value.toISOString() : String(value).trim();
  return text === '' ? null : text;
}

export class IngestionService {
  constructor(private readonly deps: IngestionServiceDeps) {}

  // -------------------------------------------------------------------------
  // Staging
  // -------------------------------------------------------------------------

  async stageBatch(input: StageBatchInput): Promise<StageBatchResult> {
    if (input.records.length === 0) {
      throw new Error('El archivo no contiene filas de datos.');
    }
    if (input.records.length > MAX_IMPORT_ROWS) {
      throw new Error(`El archivo supera el máximo de ${MAX_IMPORT_ROWS} filas.`);
    }

    const normalizedNumbers = [
      ...new Set(
        input.records
          .map((record) => cellText(record.values.numero_factura))
          .filter((value): value is string => value !== null)
          .map(normalizeInvoiceNumber),
      ),
    ];

    const [products, collections, productTypes, usdRate, knownRefs] = await Promise.all([
      this.deps.repository.listStagingProducts(),
      this.deps.catalog.listTaxonomies('collection', { activeOnly: true }),
      this.deps.catalog.listTaxonomies('product_type', { activeOnly: true }),
      this.deps.getUsdRate(),
      this.deps.repository.listKnownInvoiceRefs(normalizedNumbers),
    ]);

    const { invoices, rowErrors } = buildStaging(input.records, {
      products,
      existingInvoiceRefs: knownRefs,
      collections: collections.map(({ code, label }) => ({ code, label })),
      productTypes: productTypes.map(({ code, label }) => ({ code, label })),
      usdExchangeRate: usdRate,
    });
    if (rowErrors.length > 0) return { ok: false, rowErrors };

    const duplicateFile = await this.deps.repository.hasBatchWithFileSha(input.fileSha256);
    const batch = await this.deps.repository.createBatch({
      sourceFilename: input.sourceFilename,
      fileSha256: input.fileSha256,
      createdByUserId: input.createdByUserId ?? null,
      invoices,
    });
    return { ok: true, batch, duplicateFile };
  }

  async getBatch(batchId: string): Promise<ImportBatchView> {
    const batch = await this.deps.repository.getBatch(batchId);
    if (!batch) throw new ImportBatchNotFoundError(batchId);
    return batch;
  }

  listBatches(limit?: number): Promise<ImportBatchView[]> {
    return this.deps.repository.listBatches(limit);
  }

  readiness(batch: ImportBatchView): BatchReadiness {
    return batchReadiness(batch);
  }

  // -------------------------------------------------------------------------
  // Resolución de líneas (revisión)
  // -------------------------------------------------------------------------

  private async requireLine(batchId: string, lineId: string): Promise<LineContext> {
    const batch = await this.getBatch(batchId);
    if (batch.status !== 'draft') {
      throw new ImportBatchStateError('El lote ya no se puede editar.');
    }
    for (const invoice of batch.invoices) {
      const line = invoice.lines.find((item) => item.id === lineId);
      if (line) {
        if (invoice.status === 'confirmed') {
          throw new ImportBatchStateError('La factura ya fue confirmada.');
        }
        return { batch, invoice, line };
      }
    }
    throw new ImportBatchStateError('No se encontró la línea indicada en el lote.');
  }

  private priceAlertFor(invoice: ImportInvoiceView, line: ImportLineView, product: StagingProduct) {
    const unitCrc = convertMoney(line.unitTotalMinor, invoice.currency, 'CRC', invoice.exchangeRateUsed);
    return computePriceAlert({
      currentUnitCostCrcMinor: unitCrc,
      lastUnitCostCrcMinor: product.lastUnitCostCrcMinor,
      minHistoryCrcMinor: product.minHistoryCrcMinor,
      maxHistoryCrcMinor: product.maxHistoryCrcMinor,
    });
  }

  /** Asigna manualmente un producto existente a la línea. */
  async assignProduct(batchId: string, lineId: string, productId: string): Promise<ImportLineView> {
    const { invoice, line } = await this.requireLine(batchId, lineId);
    if (line.destination !== 'inventory') {
      throw new ImportBatchStateError('Solo las líneas de inventario llevan producto.');
    }
    const products = await this.deps.repository.listStagingProducts();
    const product = products.find((item) => item.id === productId);
    if (!product) throw new ImportBatchStateError('El producto seleccionado no existe.');

    const alert = this.priceAlertFor(invoice, line, product);
    const issues: StagingIssue[] = alert
      ? [{ severity: 'error', code: 'precio_distinto', message: alert.message }]
      : [];
    const updated: ImportLineView = {
      ...line,
      productId: product.id,
      matchStatus: 'matched',
      matchMethod: 'manual',
      newProductDraft: null,
      priceAlert: alert,
      alertAcknowledged: false,
      issues,
    };
    await this.deps.repository.saveLine(updated);
    return updated;
  }

  /** Marca la línea como producto nuevo y aplica cambios al borrador (en todas las líneas que lo comparten). */
  async setNewProductDraft(batchId: string, lineId: string, patch: DraftPatch): Promise<ImportLineView> {
    const { batch, line } = await this.requireLine(batchId, lineId);
    if (line.destination !== 'inventory') {
      throw new ImportBatchStateError('Solo las líneas de inventario pueden crear productos.');
    }

    const [products, collections, productTypes] = await Promise.all([
      this.deps.repository.listStagingProducts(),
      this.deps.catalog.listTaxonomies('collection', { activeOnly: true }),
      this.deps.catalog.listTaxonomies('product_type', { activeOnly: true }),
    ]);

    const taken = new Set(products.map((product) => product.sku.toUpperCase()));
    const sharedKey = line.newProductDraft?.key ?? line.barcode ?? normalizeText(line.productNameRaw);
    const otherDraftSkus = batch.invoices
      .flatMap((invoice) => invoice.lines)
      .filter((other) => other.newProductDraft && other.newProductDraft.key !== sharedKey)
      .map((other) => other.newProductDraft!.sku);
    for (const sku of otherDraftSkus) taken.add(sku.toUpperCase());

    const current: NewProductDraft = line.newProductDraft ?? {
      key: sharedKey,
      sku: suggestSku(line.productNameRaw, new Set(taken)),
      name: line.productNameRaw,
      brand: null,
      presentation: null,
      collectionCode: null,
      productTypeCode: null,
      priceGrossMajor: null,
      status: 'draft',
    };

    let priceGrossMajor = current.priceGrossMajor;
    if (patch.priceGrossMajor !== undefined) {
      const raw = patch.priceGrossMajor;
      if (raw === null || raw.trim() === '') {
        priceGrossMajor = null;
      } else {
        const parsed = parseDecimal(raw);
        if (!parsed.ok) throw new ImportBatchStateError(`Precio de venta: ${parsed.message}`);
        if (parsed.value.startsWith('-')) throw new ImportBatchStateError('El precio de venta no puede ser negativo.');
        priceGrossMajor = parsed.value;
      }
    }

    const collectionCode =
      patch.collectionCode === undefined
        ? current.collectionCode
        : patch.collectionCode
          ? collections.find((item) => item.code === patch.collectionCode!.toUpperCase())?.code ?? null
          : null;
    if (patch.collectionCode && !collectionCode) {
      throw new ImportBatchStateError(`La línea "${patch.collectionCode}" no existe.`);
    }
    const productTypeCode =
      patch.productTypeCode === undefined
        ? current.productTypeCode
        : patch.productTypeCode
          ? productTypes.find((item) => item.code === patch.productTypeCode!.toUpperCase())?.code ?? null
          : null;
    if (patch.productTypeCode && !productTypeCode) {
      throw new ImportBatchStateError(`La categoría "${patch.productTypeCode}" no existe.`);
    }

    const sku = (patch.sku ?? current.sku).trim().toUpperCase();
    if (taken.has(sku)) throw new ImportBatchStateError(`El SKU "${sku}" ya está en uso.`);

    const draft: NewProductDraft = {
      key: current.key,
      sku,
      name: (patch.name ?? current.name).trim(),
      brand: patch.brand === undefined ? current.brand : patch.brand?.trim() || null,
      presentation:
        patch.presentation === undefined ? current.presentation : patch.presentation?.trim() || null,
      collectionCode,
      productTypeCode,
      priceGrossMajor,
      status: priceGrossMajor === null ? 'draft' : 'active',
    };

    const issues: StagingIssue[] =
      priceGrossMajor === null
        ? [
            {
              severity: 'warning',
              code: 'pendiente_precio',
              message: 'Sin precio de venta: se creará como borrador con precio 0.',
            },
          ]
        : [];

    let result = line;
    for (const invoice of batch.invoices) {
      for (const candidate of invoice.lines) {
        const shares = candidate.id === line.id || candidate.newProductDraft?.key === draft.key;
        if (!shares) continue;
        const updated: ImportLineView = {
          ...candidate,
          productId: null,
          matchStatus: 'new',
          matchMethod: null,
          newProductDraft: draft,
          priceAlert: null,
          alertAcknowledged: false,
          issues,
        };
        await this.deps.repository.saveLine(updated);
        if (candidate.id === line.id) result = updated;
      }
    }
    return result;
  }

  async acknowledgeAlert(batchId: string, lineId: string, acknowledged: boolean): Promise<ImportLineView> {
    const { line } = await this.requireLine(batchId, lineId);
    if (!line.priceAlert) return line;
    const updated = { ...line, alertAcknowledged: acknowledged };
    await this.deps.repository.saveLine(updated);
    return updated;
  }

  async setLineDestination(
    batchId: string,
    lineId: string,
    destination: LineDestination,
    options: { expenseCategory?: ExpenseCategory; paymentMethod?: ExpensePaymentMethod } = {},
  ): Promise<ImportLineView> {
    const { invoice, line } = await this.requireLine(batchId, lineId);

    const cleared: ImportLineView = {
      ...line,
      destination,
      expenseCategory: null,
      expensePaymentMethod: null,
      matchStatus: 'matched',
      matchMethod: null,
      productId: null,
      suggestions: [],
      newProductDraft: null,
      priceAlert: null,
      alertAcknowledged: false,
      issues: [],
    };

    let updated: ImportLineView;
    if (destination === 'operating_expense') {
      if (!options.expenseCategory || !EXPENSE_CATEGORIES.includes(options.expenseCategory)) {
        throw new ImportBatchStateError('Indica una categoría de gasto válida.');
      }
      updated = {
        ...cleared,
        expenseCategory: options.expenseCategory,
        expensePaymentMethod: options.paymentMethod ?? 'other',
      };
    } else if (destination === 'personal') {
      updated = cleared;
    } else {
      const products = await this.deps.repository.listStagingProducts();
      const match = matchProduct(
        { barcode: line.barcode, sku: line.sku, name: line.productNameRaw },
        products,
      );
      updated = this.applyMatch(cleared, invoice, match, products);
    }

    await this.deps.repository.saveLine(updated);
    return updated;
  }

  private applyMatch(
    line: ImportLineView,
    invoice: ImportInvoiceView,
    match: MatchResult,
    products: readonly StagingProduct[],
  ): ImportLineView {
    const issues: StagingIssue[] = [];
    let alert = null;
    if (match.productId) {
      const product = products.find((item) => item.id === match.productId);
      if (product) alert = this.priceAlertFor(invoice, line, product);
      if (alert) issues.push({ severity: 'error', code: 'precio_distinto', message: alert.message });
    }
    if (match.status === 'needs_review') {
      issues.push({
        severity: 'error',
        code: 'requiere_revision',
        message: match.reason ?? 'Confirma el producto.',
      });
    }
    return {
      ...line,
      matchStatus: match.status,
      matchMethod: match.method,
      productId: match.productId,
      suggestions: match.suggestions,
      priceAlert: alert,
      issues,
    };
  }

  async setInvoiceExcluded(batchId: string, invoiceId: string, excluded: boolean): Promise<void> {
    const batch = await this.getBatch(batchId);
    if (batch.status !== 'draft') throw new ImportBatchStateError('El lote ya no se puede editar.');
    const invoice = batch.invoices.find((item) => item.id === invoiceId);
    if (!invoice) throw new ImportBatchStateError('No se encontró la factura en el lote.');
    if (invoice.status === 'confirmed') throw new ImportBatchStateError('La factura ya fue confirmada.');

    const isDuplicate = invoice.issues.some((issue) => issue.code === 'factura_duplicada');
    await this.deps.repository.setInvoiceStatus(
      invoiceId,
      excluded ? 'excluded' : isDuplicate ? 'blocked_duplicate' : 'staged',
    );
  }

  async discardBatch(batchId: string): Promise<void> {
    const batch = await this.getBatch(batchId);
    if (batch.status !== 'draft') throw new ImportBatchStateError('Solo se puede descartar un borrador.');
    await this.deps.repository.setBatchStatus(batchId, 'discarded');
  }

  // -------------------------------------------------------------------------
  // Confirmación atómica
  // -------------------------------------------------------------------------

  async confirmBatch(batchId: string, userId: string | null = null): Promise<ImportBatchView> {
    return this.deps.unitOfWork.run(async (deps) => {
      const batch = await deps.imports.getBatch(batchId);
      if (!batch) throw new ImportBatchNotFoundError(batchId);
      if (batch.status !== 'draft') {
        throw new ImportBatchStateError('Este lote ya fue confirmado o descartado.');
      }

      const readiness = batchReadiness(batch);
      if (!readiness.canConfirm) throw new ImportNotReadyError(readiness.blockers);

      const toConfirm = batch.invoices.filter((invoice) => invoice.status === 'staged');
      const known = await deps.imports.listKnownInvoiceRefs(
        toConfirm.map((invoice) => invoice.invoiceNumberNormalized),
      );
      const repeated = toConfirm.find((invoice) => known.has(invoice.invoiceNumberNormalized));
      if (repeated) throw new DuplicateInvoiceError(repeated.invoiceNumber);

      const createdProducts = new Map<string, string>();
      let unitsReceived = 0;
      let inventoryTotal: MinorUnits = 0n;
      let expenseTotal: MinorUnits = 0n;
      let personalTotal: MinorUnits = 0n;

      for (const invoice of toConfirm) {
        const inventoryLines = invoice.lines.filter((line) => line.destination === 'inventory');
        const items: { productId: string; quantity: number; finalUnitCostMajor: string }[] = [];

        for (const line of inventoryLines) {
          let productId = line.productId;
          if (!productId) {
            const draft = line.newProductDraft!;
            productId = createdProducts.get(draft.key) ?? null;
            if (!productId) {
              const created = await deps.catalog.createProduct({
                sku: draft.sku,
                name: draft.name,
                barcode: line.barcode,
                brand: draft.brand,
                presentation: draft.presentation,
                categoryCode: draft.collectionCode!,
                productTypeCode: draft.productTypeCode,
                currency: 'CRC',
                priceMajor: draft.priceGrossMajor ?? '0',
                priceInputMode: 'gross_vat_included',
                status: draft.status,
                published: false,
                initialStock: 0,
                createdByUserId: userId,
              });
              productId = created.id;
              createdProducts.set(draft.key, productId);
            }
          }
          items.push({
            productId,
            quantity: line.quantity,
            finalUnitCostMajor: minorToMajorString(line.unitTotalMinor),
          });
          unitsReceived += line.quantity;
        }

        let purchaseId: string | null = null;
        if (items.length > 0) {
          const taxRates = new Set(inventoryLines.map((line) => line.taxBps));
          const purchase = await deps.purchases.recordPurchase({
            purchaseDate: invoice.invoiceDate,
            currency: invoice.currency,
            exchangeRateUsed: invoice.exchangeRateUsed,
            items,
            taxRateInformativeBps: taxRates.size === 1 ? [...taxRates][0]! : null,
            sourceDocumentRef: invoice.invoiceNumber,
            sourceChannel: 'excel',
            notes: `Importación ${batch.sourceFilename}`,
            rawMetadata: {
              importBatchId: batch.id,
              importInvoiceId: invoice.id,
              supplierName: invoice.supplierName,
              declaredTotalMinor: invoice.declaredTotalMinor?.toString() ?? null,
              computedTotalMinor: invoice.computedTotalMinor.toString(),
            },
            createdByUserId: userId,
          });
          purchaseId = purchase.id;
          inventoryTotal += purchase.totalPaidCrcMinor;
        }

        for (const line of invoice.lines) {
          if (line.destination === 'operating_expense') {
            const expense = await deps.expenses.recordExpense({
              expenseDate: invoice.invoiceDate,
              category: line.expenseCategory!,
              description: `${line.productNameRaw} ×${line.quantity}`,
              currency: invoice.currency,
              exchangeRateUsed: invoice.exchangeRateUsed,
              amountMajor: minorToMajorString(line.lineTotalMinor),
              paymentMethod: line.expensePaymentMethod ?? 'other',
              receiptRef: invoice.invoiceNumber,
              notes: `Importación ${batch.sourceFilename}`,
              createdByUserId: userId,
            });
            expenseTotal += expense.amountCrcMinor;
            await deps.imports.saveLine({ ...line, expenseId: expense.id });
          } else if (line.destination === 'personal') {
            personalTotal += convertMoney(line.lineTotalMinor, invoice.currency, 'CRC', invoice.exchangeRateUsed);
          }
        }

        await deps.imports.setInvoiceStatus(invoice.id, 'confirmed', purchaseId);
      }

      const summary: ImportBatchSummary = {
        invoicesConfirmed: toConfirm.length,
        productsCreated: createdProducts.size,
        unitsReceived,
        inventoryTotalCrcMinor: inventoryTotal,
        expenseTotalCrcMinor: expenseTotal,
        personalTotalCrcMinor: personalTotal,
      };
      await deps.imports.setBatchStatus(batch.id, 'confirmed', summary);

      const confirmed = await deps.imports.getBatch(batch.id);
      if (!confirmed) throw new ImportBatchNotFoundError(batch.id);
      return confirmed;
    });
  }
}

export function createIngestionService(): IngestionService {
  const exchangeRates = createExchangeRateService();
  return new IngestionService({
    repository: new DrizzleImportRepository(),
    catalog: new CatalogService(new DrizzleCatalogRepository()),
    unitOfWork: new DrizzleUnitOfWork(),
    getUsdRate: async () => {
      try {
        return (await exchangeRates.getActiveRate()).snapshot.sellRate;
      } catch {
        return null;
      }
    },
  });
}
