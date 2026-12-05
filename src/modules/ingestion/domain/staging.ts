import { convertMoney, normalizeExchangeRate, toMinorUnits, type CurrencyCode, type MinorUnits } from '@/core/money';
import { generateProductSku } from '@/modules/catalog/sku';
import { computeLineCost } from './cost';
import { matchProduct, type CatalogCandidate, type MatchMethod, type MatchSuggestion } from './match';
import {
  normalizeInvoiceNumber,
  normalizeText,
  parseBarcode,
  parseBoolean,
  parseDate,
  parseDecimal,
  parseInteger,
  parsePercentToBps,
  type ParseResult,
} from './normalize';
import {
  computePriceAlert,
  DEFAULT_PRICE_ALERT_BPS,
  detectBatchPriceConflicts,
  type PriceAlert,
} from './price-alert';
import type { Cell, RawRecord, TemplateColumn } from './template';

export type LineDestination = 'inventory' | 'personal' | 'operating_expense';
export type ExpenseCategory = 'packaging' | 'shipping' | 'marketing' | 'platform' | 'royalties' | 'other';
export type ExpensePaymentMethod = 'sinpe_movil' | 'bank_transfer' | 'cash' | 'card' | 'other';
export type InvoiceStatus = 'staged' | 'blocked_duplicate';

export interface StagingIssue {
  readonly severity: 'error' | 'warning';
  readonly code: string;
  readonly message: string;
}

export interface RowError {
  readonly rowNumber: number;
  readonly field: TemplateColumn | 'fila';
  readonly message: string;
}

export interface NewProductDraft {
  readonly key: string;
  readonly sku: string;
  readonly name: string;
  readonly brand: string | null;
  readonly presentation: string | null;
  readonly collectionCode: string | null;
  readonly productTypeCode: string | null;
  /** Precio de venta con IVA en unidades mayores ("12500.00"); null = pendiente de precio. */
  readonly priceGrossMajor: string | null;
  readonly status: 'active' | 'draft';
}

export interface StagedLine {
  readonly rowNumber: number;
  readonly raw: Partial<Record<TemplateColumn, Cell>>;
  readonly productNameRaw: string;
  readonly barcode: string | null;
  readonly sku: string | null;
  readonly quantity: number;
  readonly unitBaseMinor: MinorUnits;
  readonly taxBps: number;
  readonly taxIncluded: boolean;
  readonly unitTotalMinor: MinorUnits;
  readonly lineTotalMinor: MinorUnits;
  readonly destination: LineDestination;
  readonly expenseCategory: ExpenseCategory | null;
  readonly expensePaymentMethod: ExpensePaymentMethod | null;
  readonly matchStatus: 'matched' | 'new' | 'needs_review';
  readonly matchMethod: MatchMethod | null;
  readonly productId: string | null;
  readonly suggestions: readonly MatchSuggestion[];
  readonly newProductDraft: NewProductDraft | null;
  readonly priceAlert: PriceAlert | null;
  readonly issues: readonly StagingIssue[];
}

export interface StagedInvoice {
  readonly invoiceNumber: string;
  readonly invoiceNumberNormalized: string;
  readonly invoiceDate: Date;
  readonly supplierName: string | null;
  readonly currency: CurrencyCode;
  readonly exchangeRateUsed: string;
  readonly declaredTotalMinor: MinorUnits | null;
  readonly computedTotalMinor: MinorUnits;
  readonly status: InvoiceStatus;
  readonly lines: readonly StagedLine[];
  readonly issues: readonly StagingIssue[];
}

export interface StagingProduct extends CatalogCandidate {
  readonly lastUnitCostCrcMinor: MinorUnits;
  readonly minHistoryCrcMinor?: MinorUnits | null;
  readonly maxHistoryCrcMinor?: MinorUnits | null;
}

export interface TaxonomyOption {
  readonly code: string;
  readonly label: string;
}

export interface StagingContext {
  readonly products: readonly StagingProduct[];
  /** Números de factura ya registrados, normalizados. */
  readonly existingInvoiceRefs: ReadonlySet<string>;
  readonly collections: readonly TaxonomyOption[];
  readonly productTypes: readonly TaxonomyOption[];
  /** Tipo de cambio vigente CRC por USD (ej. "512.3400"). */
  readonly usdExchangeRate: string | null;
  readonly priceAlertThresholdBps?: number;
}

export interface StagingResult {
  readonly invoices: readonly StagedInvoice[];
  readonly rowErrors: readonly RowError[];
}

const DESTINATION_ALIASES: Record<string, LineDestination> = {
  inventario: 'inventory',
  inventory: 'inventory',
  personal: 'personal',
  uso_personal: 'personal',
  no_negocio: 'personal',
  gasto_operativo: 'operating_expense',
  gasto: 'operating_expense',
  operating_expense: 'operating_expense',
};

const EXPENSE_CATEGORY_ALIASES: Record<string, ExpenseCategory> = {
  packaging: 'packaging',
  empaque: 'packaging',
  empaques: 'packaging',
  shipping: 'shipping',
  envio: 'shipping',
  envios: 'shipping',
  marketing: 'marketing',
  publicidad: 'marketing',
  pauta: 'marketing',
  platform: 'platform',
  plataforma: 'platform',
  royalties: 'royalties',
  regalias: 'royalties',
  other: 'other',
  otro: 'other',
  otros: 'other',
};

const PAYMENT_ALIASES: Record<string, ExpensePaymentMethod> = {
  sinpe_movil: 'sinpe_movil',
  sinpe: 'sinpe_movil',
  bank_transfer: 'bank_transfer',
  transferencia: 'bank_transfer',
  cash: 'cash',
  efectivo: 'cash',
  card: 'card',
  tarjeta: 'card',
  other: 'other',
  otro: 'other',
};

const CURRENCY_ALIASES: Record<string, CurrencyCode> = {
  crc: 'CRC',
  colones: 'CRC',
  colon: 'CRC',
  usd: 'USD',
  dolares: 'USD',
  dolar: 'USD',
};

function key(value: string): string {
  return normalizeText(value).replace(/ /g, '_');
}

function text(cell: Cell): string | null {
  if (cell === null || cell === undefined) return null;
  const value = cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim();
  return value === '' ? null : value;
}

function resolveTaxonomy(value: string | null, options: readonly TaxonomyOption[]): string | null {
  if (!value) return null;
  const wanted = normalizeText(value);
  const hit = options.find(
    (option) => normalizeText(option.code) === wanted || normalizeText(option.label) === wanted,
  );
  return hit?.code ?? null;
}

/**
 * Sugiere un SKU legible a partir del nombre y, si hay código de barras,
 * agrega sus últimos 4 dígitos para distinguir productos homónimos.
 */
export function suggestSku(name: string, taken: Set<string>, barcode?: string | null): string {
  return generateProductSku(name, taken, barcode);
}

interface ParsedRow {
  readonly record: RawRecord;
  readonly invoiceNumber: string;
  readonly normalizedNumber: string;
  readonly date: Date;
  readonly supplier: string | null;
  readonly currency: CurrencyCode;
  readonly declaredTotal: string | null;
  readonly productName: string;
  readonly barcode: string | null;
  readonly sku: string | null;
  readonly quantity: number;
  readonly unitBaseMajor: string;
  readonly taxBps: number;
  readonly taxIncluded: boolean;
  readonly destination: LineDestination;
  readonly expenseCategory: ExpenseCategory | null;
  readonly paymentMethod: ExpensePaymentMethod | null;
  readonly collection: string | null;
  readonly productType: string | null;
  readonly brand: string | null;
  readonly presentation: string | null;
  readonly priceGrossMajor: string | null;
}

function parseRow(record: RawRecord, errors: RowError[]): ParsedRow | null {
  const values = record.values;
  const startCount = errors.length;
  const push = (field: TemplateColumn, message: string) =>
    errors.push({ rowNumber: record.rowNumber, field, message });

  const need = <T>(field: TemplateColumn, result: ParseResult<T>): T | null => {
    if (result.ok) return result.value;
    push(field, result.message);
    return null;
  };
  const required = (field: TemplateColumn): string | null => {
    const value = text(values[field]);
    if (value === null) push(field, 'Es obligatorio.');
    return value;
  };

  const invoiceNumber = required('numero_factura');
  const productName = required('producto');

  const dateCell = values.fecha;
  const date =
    dateCell === null || dateCell === undefined
      ? (push('fecha', 'Es obligatorio.'), null)
      : need('fecha', parseDate(dateCell as string | number | Date));

  const currencyText = required('moneda');
  let currency: CurrencyCode | null = null;
  if (currencyText) {
    currency = CURRENCY_ALIASES[key(currencyText)] ?? null;
    if (!currency) push('moneda', `"${currencyText}" debe ser CRC o USD.`);
  }

  const quantityCell = values.cantidad;
  const quantity =
    quantityCell === null || quantityCell === undefined
      ? (push('cantidad', 'Es obligatorio.'), null)
      : need('cantidad', parseInteger(quantityCell as string | number));
  if (quantity !== null && quantity < 1) push('cantidad', 'La cantidad debe ser al menos 1.');

  const costCell = values.costo_unitario;
  const unitBaseMajor =
    costCell === null || costCell === undefined
      ? (push('costo_unitario', 'Es obligatorio.'), null)
      : need('costo_unitario', parseDecimal(costCell as string | number));
  if (unitBaseMajor !== null && unitBaseMajor.startsWith('-')) {
    push('costo_unitario', 'El costo no puede ser negativo.');
  }
  if (unitBaseMajor !== null && /^0+(\.0+)?$/.test(unitBaseMajor)) {
    push('costo_unitario', 'El costo debe ser mayor que cero.');
  }

  const taxBps = need('impuesto_pct', parsePercentToBps(values.impuesto_pct as string | number | null));
  const taxIncluded = need(
    'impuesto_incluido',
    parseBoolean(values.impuesto_incluido as string | number | boolean | null),
  );
  const barcode = need('barcode', parseBarcode(values.barcode as string | number | null));

  const destinationText = required('destino');
  let destination: LineDestination | null = null;
  if (destinationText) {
    destination = DESTINATION_ALIASES[key(destinationText)] ?? null;
    if (!destination) {
      push('destino', `"${destinationText}" debe ser inventario, personal o gasto_operativo.`);
    }
  }

  let expenseCategory: ExpenseCategory | null = null;
  let paymentMethod: ExpensePaymentMethod | null = null;
  if (destination === 'operating_expense') {
    const categoryText = text(values.categoria_gasto);
    if (!categoryText) {
      push('categoria_gasto', 'Es obligatoria cuando el destino es gasto_operativo.');
    } else {
      expenseCategory = EXPENSE_CATEGORY_ALIASES[key(categoryText)] ?? null;
      if (!expenseCategory) push('categoria_gasto', `"${categoryText}" no es una categoría de gasto válida.`);
    }
    const paymentText = text(values.metodo_pago);
    if (!paymentText) {
      paymentMethod = 'other';
    } else {
      paymentMethod = PAYMENT_ALIASES[key(paymentText)] ?? null;
      if (!paymentMethod) push('metodo_pago', `"${paymentText}" no es un método de pago válido.`);
    }
  }

  let priceGrossMajor: string | null = null;
  const priceCell = values.precio_venta_con_iva;
  if (priceCell !== null && priceCell !== undefined) {
    priceGrossMajor = need('precio_venta_con_iva', parseDecimal(priceCell as string | number));
    if (priceGrossMajor !== null && priceGrossMajor.startsWith('-')) {
      push('precio_venta_con_iva', 'El precio no puede ser negativo.');
    }
  }

  let declaredTotal: string | null = null;
  const totalCell = values.total_factura;
  if (totalCell !== null && totalCell !== undefined) {
    declaredTotal = need('total_factura', parseDecimal(totalCell as string | number));
  }

  if (errors.length > startCount) return null;

  return {
    record,
    invoiceNumber: invoiceNumber!,
    normalizedNumber: normalizeInvoiceNumber(invoiceNumber!),
    date: date!,
    supplier: text(values.proveedor),
    currency: currency!,
    declaredTotal,
    productName: productName!,
    barcode,
    sku: text(values.sku)?.toUpperCase() ?? null,
    quantity: quantity!,
    unitBaseMajor: unitBaseMajor!,
    taxBps: taxBps!,
    taxIncluded: taxIncluded!,
    destination: destination!,
    expenseCategory,
    paymentMethod,
    collection: text(values.linea),
    productType: text(values.categoria),
    brand: text(values.marca),
    presentation: text(values.presentacion),
    priceGrossMajor,
  };
}

/**
 * Convierte registros de plantilla en facturas en staging. Función pura:
 * no escribe nada; recibe el contexto (catálogo, facturas existentes, tipo de cambio).
 * Si `rowErrors` no está vacío, el lote no debe crearse (errores de formato).
 */
export function buildStaging(records: readonly RawRecord[], context: StagingContext): StagingResult {
  const rowErrors: RowError[] = [];
  const parsed: ParsedRow[] = [];
  for (const record of records) {
    const row = parseRow(record, rowErrors);
    if (row) parsed.push(row);
  }
  if (rowErrors.length > 0) return { invoices: [], rowErrors };

  const groups = new Map<string, ParsedRow[]>();
  for (const row of parsed) {
    const list = groups.get(row.normalizedNumber) ?? [];
    list.push(row);
    groups.set(row.normalizedNumber, list);
  }

  const threshold = context.priceAlertThresholdBps ?? DEFAULT_PRICE_ALERT_BPS;
  const takenSkus = new Set(context.products.map((product) => product.sku.toUpperCase()));
  const newProductSkuByKey = new Map<string, string>();
  const productById = new Map(context.products.map((product) => [product.id, product]));

  const invoices: StagedInvoice[] = [];
  const crcCostByLine = new Map<string, MinorUnits>();

  for (const rows of groups.values()) {
    const head = rows[0]!;
    const invoiceIssues: StagingIssue[] = [];
    const mismatch = rows.find(
      (row) =>
        row.date.getTime() !== head.date.getTime() ||
        row.currency !== head.currency ||
        (row.supplier ?? '') !== (head.supplier ?? ''),
    );
    if (mismatch) {
      invoiceIssues.push({
        severity: 'error',
        code: 'cabecera_inconsistente',
        message: `La factura ${head.invoiceNumber} tiene fecha, moneda o proveedor distintos entre filas (fila ${mismatch.record.rowNumber}).`,
      });
    }

    const notices = [...new Set(rows.flatMap((row) => row.record.notices ?? []))];
    for (const notice of notices) {
      invoiceIssues.push({ severity: 'warning', code: 'aviso_archivo', message: notice });
    }

    let rate = '1.0000';
    if (head.currency === 'USD') {
      if (!context.usdExchangeRate) {
        invoiceIssues.push({
          severity: 'error',
          code: 'sin_tipo_cambio',
          message: 'No hay tipo de cambio disponible para facturas en USD.',
        });
      } else {
        rate = normalizeExchangeRate(context.usdExchangeRate).formatted;
      }
    }

    const duplicate = context.existingInvoiceRefs.has(head.normalizedNumber);
    if (duplicate) {
      invoiceIssues.push({
        severity: 'error',
        code: 'factura_duplicada',
        message: `La factura ${head.invoiceNumber} ya fue registrada.`,
      });
    }

    const lines: StagedLine[] = [];
    let computedTotal = 0n;

    for (const row of rows) {
      const issues: StagingIssue[] = [];
      const unitBaseMinor = toMinorUnits(row.unitBaseMajor, row.currency);
      const cost = computeLineCost({
        unitBaseMinor,
        taxBps: row.taxBps,
        taxIncluded: row.taxIncluded,
        quantity: row.quantity,
      });
      computedTotal += cost.lineTotalMinor;

      let matchStatus: StagedLine['matchStatus'] = 'matched';
      let matchMethod: MatchMethod | null = null;
      let productId: string | null = null;
      let suggestions: readonly MatchSuggestion[] = [];
      let draft: NewProductDraft | null = null;
      let linePriceAlert: PriceAlert | null = null;

      if (row.destination === 'inventory') {
        const match = matchProduct(
          { barcode: row.barcode, sku: row.sku, name: row.productName },
          context.products,
        );
        matchStatus = match.status;
        matchMethod = match.method;
        productId = match.productId;
        suggestions = match.suggestions;

        if (match.status === 'needs_review') {
          issues.push({
            severity: 'error',
            code: 'requiere_revision',
            message: match.reason ?? 'Confirma el producto.',
          });
        }

        if (match.status === 'new') {
          const collectionCode = resolveTaxonomy(row.collection, context.collections);
          const productTypeCode = resolveTaxonomy(row.productType, context.productTypes);
          if (!collectionCode) {
            issues.push({
              severity: 'error',
              code: 'linea_requerida',
              message: row.collection
                ? `La línea "${row.collection}" no existe.`
                : 'Indica la línea del producto nuevo.',
            });
          }
          if (row.productType && !productTypeCode) {
            issues.push({
              severity: 'error',
              code: 'categoria_desconocida',
              message: `La categoría "${row.productType}" no existe.`,
            });
          }
          if (row.priceGrossMajor === null) {
            issues.push({
              severity: 'warning',
              code: 'pendiente_precio',
              message: 'Sin precio de venta: se creará como borrador con precio 0.',
            });
          }
          const draftKey = row.barcode ?? normalizeText(row.productName);
          let sku = newProductSkuByKey.get(draftKey);
          if (!sku) {
            sku = suggestSku(row.productName, takenSkus, row.barcode);
            newProductSkuByKey.set(draftKey, sku);
          } else {
            issues.push({
              severity: 'warning',
              code: 'nuevo_repetido',
              message: 'Este producto nuevo aparece más de una vez en el lote; se creará una sola vez.',
            });
          }
          draft = {
            key: draftKey,
            sku,
            name: row.productName,
            brand: row.brand,
            presentation: row.presentation,
            collectionCode,
            productTypeCode,
            priceGrossMajor: row.priceGrossMajor,
            status: row.priceGrossMajor === null ? 'draft' : 'active',
          };
        }

        if (productId) {
          const product = productById.get(productId);
          const unitCrc = convertMoney(cost.unitTotalMinor, row.currency, 'CRC', rate);
          crcCostByLine.set(`${head.normalizedNumber}:${row.record.rowNumber}`, unitCrc);
          if (product) {
            linePriceAlert = computePriceAlert({
              currentUnitCostCrcMinor: unitCrc,
              lastUnitCostCrcMinor: product.lastUnitCostCrcMinor,
              minHistoryCrcMinor: product.minHistoryCrcMinor,
              maxHistoryCrcMinor: product.maxHistoryCrcMinor,
              thresholdBps: threshold,
            });
            if (linePriceAlert) {
              issues.push({
                severity: 'error',
                code: 'precio_distinto',
                message: linePriceAlert.message,
              });
            }
          }
        }
      }

      lines.push({
        rowNumber: row.record.rowNumber,
        raw: row.record.values,
        productNameRaw: row.productName,
        barcode: row.barcode,
        sku: row.sku,
        quantity: row.quantity,
        unitBaseMinor,
        taxBps: row.taxBps,
        taxIncluded: row.taxIncluded,
        unitTotalMinor: cost.unitTotalMinor,
        lineTotalMinor: cost.lineTotalMinor,
        destination: row.destination,
        expenseCategory: row.expenseCategory,
        expensePaymentMethod: row.paymentMethod,
        matchStatus,
        matchMethod,
        productId,
        suggestions,
        newProductDraft: draft,
        priceAlert: linePriceAlert,
        issues,
      });
    }

    const declaredRow = rows.find((row) => row.declaredTotal !== null);
    const declaredTotalMinor = declaredRow
      ? toMinorUnits(declaredRow.declaredTotal!, head.currency)
      : null;
    if (declaredTotalMinor !== null && declaredTotalMinor !== computedTotal) {
      invoiceIssues.push({
        severity: 'warning',
        code: 'cuadre',
        message: `El total declarado (${declaredTotalMinor}) no coincide con el calculado (${computedTotal}) en céntimos.`,
      });
    }

    invoices.push({
      invoiceNumber: head.invoiceNumber,
      invoiceNumberNormalized: head.normalizedNumber,
      invoiceDate: head.date,
      supplierName: head.supplier,
      currency: head.currency,
      exchangeRateUsed: rate,
      declaredTotalMinor,
      computedTotalMinor: computedTotal,
      status: duplicate ? 'blocked_duplicate' : 'staged',
      lines,
      issues: invoiceIssues,
    });
  }

  return { invoices: applyBatchConflicts(invoices, crcCostByLine, threshold), rowErrors };
}

/** Marca el mismo producto con costos distintos dentro del mismo lote (alerta bloqueante hasta aceptar). */
function applyBatchConflicts(
  invoices: readonly StagedInvoice[],
  crcCostByLine: ReadonlyMap<string, MinorUnits>,
  threshold: number,
): StagedInvoice[] {
  const points = invoices.flatMap((invoice) =>
    invoice.lines
      .filter((line) => line.productId && crcCostByLine.has(`${invoice.invoiceNumberNormalized}:${line.rowNumber}`))
      .map((line) => ({
        key: `${invoice.invoiceNumberNormalized}:${line.rowNumber}`,
        productId: line.productId!,
        unitCostCrcMinor: crcCostByLine.get(`${invoice.invoiceNumberNormalized}:${line.rowNumber}`)!,
      })),
  );
  const conflicts = detectBatchPriceConflicts(points, threshold);
  if (conflicts.size === 0) return [...invoices];

  return invoices.map((invoice) => ({
    ...invoice,
    lines: invoice.lines.map((line) => {
      const alert = conflicts.get(`${invoice.invoiceNumberNormalized}:${line.rowNumber}`);
      if (!alert) return line;
      return {
        ...line,
        priceAlert: line.priceAlert ?? alert,
        issues: [
          ...line.issues,
          { severity: 'error', code: 'precio_distinto_lote', message: alert.message } as const,
        ],
      };
    }),
  }));
}
