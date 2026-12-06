import type { CurrencyCode } from '@/core/money';
import { normalizeText, parseDate, parseDecimal } from './normalize';
import type { Cell, RawRecord, TemplateColumn } from './template';

/**
 * Layout de factura "humana": una hoja por factura con fila de título,
 * metadatos (tienda, fecha, referencia) y una tabla de productos con
 * columnas en español. Se usa cuando el archivo no sigue la plantilla
 * estricta de importación.
 */

type InvoiceColumn =
  | 'producto'
  | 'barcode'
  | 'cantidad'
  | 'costo_unitario'
  | 'impuesto_pct'
  | 'total_linea';

export interface InvoiceLayoutDetection {
  readonly headerIndex: number;
  readonly columns: ReadonlyMap<InvoiceColumn, number>;
}

const COLUMN_ALIASES: Record<string, InvoiceColumn> = {
  producto: 'producto',
  descripcion: 'producto',
  detalle: 'producto',
  'codigo de barras': 'barcode',
  'codigo de barra': 'barcode',
  codigo: 'barcode',
  barcode: 'barcode',
  ean: 'barcode',
  cantidad: 'cantidad',
  unidades: 'cantidad',
  'precio unitario': 'costo_unitario',
  'costo unitario': 'costo_unitario',
  'precio compra': 'costo_unitario',
  'tasa de tax': 'impuesto_pct',
  'tasa de impuesto': 'impuesto_pct',
  'tasa tax': 'impuesto_pct',
  impuesto: 'impuesto_pct',
  tax: 'impuesto_pct',
  'total con tax': 'total_linea',
  'total con impuesto': 'total_linea',
  'total linea': 'total_linea',
};

function headerKey(cell: Cell): string {
  const text = cell === null || cell === undefined || cell instanceof Date ? '' : String(cell);
  return normalizeText(text)
    .replace(/\b(usd|crc|colones|dolares|dolar)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapColumns(row: readonly Cell[]): Map<InvoiceColumn, number> {
  const map = new Map<InvoiceColumn, number>();
  row.forEach((cell, index) => {
    const column = COLUMN_ALIASES[headerKey(cell)];
    if (column && !map.has(column)) map.set(column, index);
  });
  return map;
}

/** Detecta la fila de encabezado de productos y sus columnas (producto + cantidad + costo). */
export function detectInvoiceLayout(rows: readonly (readonly Cell[])[]): InvoiceLayoutDetection | null {
  for (let index = 0; index < Math.min(rows.length, 30); index += 1) {
    const columns = mapColumns(rows[index] ?? []);
    if (columns.has('producto') && columns.has('cantidad') && columns.has('costo_unitario')) {
      return { headerIndex: index, columns };
    }
  }
  return null;
}

function cellText(cell: Cell): string | null {
  if (cell === null || cell === undefined) return null;
  const text = cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim();
  return text === '' ? null : text;
}

function cleanLabel(value: string | null): string | null {
  if (!value) return null;
  const text = value.trim();
  if (/^(no\s+(indicad[ao]|legible|disponible)|n\/?a|s\/?n|-+)$/i.test(text)) return null;
  return text;
}

interface Metadata {
  readonly title: string | null;
  readonly supplier: string | null;
  readonly dateText: string | null;
  readonly reference: string | null;
}

function readMetadata(rows: readonly (readonly Cell[])[], headerIndex: number): Metadata {
  let title: string | null = null;
  let supplier: string | null = null;
  let dateText: string | null = null;
  let reference: string | null = null;

  for (let index = 0; index < headerIndex; index += 1) {
    const row = rows[index] ?? [];
    const first = cellText(row[0]);
    if (!first) continue;
    const key = normalizeText(first).replace(/:$/, '');
    if (key === 'tienda' || key === 'proveedor' || key === 'store' || key === 'supplier') {
      supplier ??= cleanLabel(cellText(row[1]));
    } else if (key === 'fecha' || key === 'date') {
      dateText ??= cellText(row[1]);
    } else if (key === 'referencia' || key === 'reference') {
      reference ??= cleanLabel(cellText(row[1]));
    } else if (!title && /^factura\b/i.test(first)) {
      title = first;
    }
  }

  return { title, supplier, dateText, reference };
}

function invoiceNumberFrom(text: string | null): string | null {
  if (!text) return null;
  const match = /^factura\s*#?\s*[0-9A-Za-z-]+/i.exec(text);
  return match ? match[0].replace(/\s+/g, ' ').trim() : null;
}

function resolveInvoiceNumber(metadata: Metadata, sheetName: string, fileName: string): string {
  const fromTitle = invoiceNumberFrom(metadata.title);
  if (fromTitle) return fromTitle;
  const fromSheet = invoiceNumberFrom(sheetName);
  if (fromSheet) return fromSheet;
  if (metadata.reference) return metadata.reference;
  const fromFile = fileName.replace(/\.[^.]+$/, '').trim();
  return fromFile || `Factura ${sheetName || 'sin nombre'}`;
}

function detectCurrency(rows: readonly (readonly Cell[])[], headerIndex: number): CurrencyCode {
  const sample = rows
    .slice(0, Math.min(headerIndex + 2, rows.length))
    .flat()
    .map((cell) => (typeof cell === 'string' ? cell : ''))
    .join(' ');
  const text = normalizeText(sample);
  if (/\busd\b|\bdolar/.test(text)) return 'USD';
  return 'CRC';
}

/** Convierte 0.07 (fracción) o 7 (porcentaje) a puntos porcentuales (7). */
function taxPercent(cell: Cell): number {
  const text = cellText(cell);
  if (text === null) return 0;
  const parsed = parseDecimal(text.replace('%', '').trim());
  if (!parsed.ok) return 0;
  const value = Number(parsed.value);
  if (!Number.isFinite(value) || value < 0) return 0;
  if (value > 0 && value <= 1) return Number((value * 100).toFixed(4));
  return value;
}

interface BarcodeResult {
  readonly value: string | null;
  readonly invalid: boolean;
}

function sanitizeBarcode(cell: Cell): BarcodeResult {
  const text = cellText(cell);
  if (text === null) return { value: null, invalid: false };
  const cleaned = text.replace(/[\s*-]/g, '');
  if (/^\d{8,14}$/.test(cleaned)) return { value: cleaned, invalid: false };
  return { value: null, invalid: true };
}

function readDeclaredTotal(row: readonly Cell[], columns: ReadonlyMap<InvoiceColumn, number>): Cell {
  const totalIndex = columns.get('total_linea');
  if (totalIndex !== undefined) {
    const cell = row[totalIndex];
    if (cell !== null && cell !== undefined && cellText(cell) !== null) return cell;
  }
  for (let index = row.length - 1; index >= 0; index -= 1) {
    const cell = row[index];
    if (typeof cell === 'number') return cell;
    if (typeof cell === 'string' && parseDecimal(cell).ok) return cell;
  }
  return null;
}

export interface InvoiceLayoutContext {
  readonly sheetName: string;
  readonly fileName: string;
  readonly today: Date;
}

export interface InvoiceLayoutResult {
  readonly records: readonly RawRecord[];
  readonly notices: readonly string[];
}

/** Extrae registros de una hoja con layout de factura humana. */
export function extractInvoiceLayoutRecords(
  rows: readonly (readonly Cell[])[],
  detection: InvoiceLayoutDetection,
  context: InvoiceLayoutContext,
): InvoiceLayoutResult {
  const metadata = readMetadata(rows, detection.headerIndex);
  const invoiceNumber = resolveInvoiceNumber(metadata, context.sheetName, context.fileName);
  const currency = detectCurrency(rows, detection.headerIndex);
  const notices: string[] = [];

  const parsedDate = metadata.dateText ? parseDate(metadata.dateText) : null;
  let invoiceDate: Date;
  if (parsedDate?.ok) {
    invoiceDate = parsedDate.value;
  } else {
    const now = context.today;
    invoiceDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12));
    notices.push(
      'La fecha de la factura no estaba indicada o no era válida; se usó la fecha de hoy. Edita la cabecera para corregirla.',
    );
  }

  const columns = detection.columns;
  const productIndex = columns.get('producto')!;
  const quantityIndex = columns.get('cantidad')!;
  const costIndex = columns.get('costo_unitario')!;
  const barcodeIndex = columns.get('barcode');
  const taxIndex = columns.get('impuesto_pct');

  const records: RawRecord[] = [];
  let declaredTotal: Cell = null;
  let invalidBarcodes = 0;

  for (let index = detection.headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    const first = cellText(row[0]);
    if (first && normalizeText(first).startsWith('total')) {
      declaredTotal = readDeclaredTotal(row, columns);
      break;
    }

    const productName = cellText(row[productIndex]);
    if (!productName) continue;

    const quantity = row[quantityIndex];
    const cost = row[costIndex];
    if (cellText(quantity) === null && cellText(cost) === null) {
      // Fila de nota/pie: sin cantidad ni costo.
      continue;
    }

    const barcode = barcodeIndex === undefined ? { value: null, invalid: false } : sanitizeBarcode(row[barcodeIndex]);
    if (barcode.invalid) invalidBarcodes += 1;

    const values: Partial<Record<TemplateColumn, Cell>> = {
      numero_factura: invoiceNumber,
      fecha: invoiceDate,
      proveedor: metadata.supplier,
      moneda: currency,
      producto: productName,
      barcode: barcode.value,
      cantidad: quantity,
      costo_unitario: cost,
      impuesto_pct: taxIndex === undefined ? 0 : taxPercent(row[taxIndex]),
      impuesto_incluido: false,
      destino: 'inventario',
    };

    records.push({ rowNumber: index + 1, values });
  }

  if (invalidBarcodes > 0) {
    notices.push(
      `Se ignoraron ${invalidBarcodes} código(s) de barras ilegibles o con longitud atípica; asígnalos manualmente si aplica.`,
    );
  }

  if (records.length === 0) return { records: [], notices };

  const withTotal =
    declaredTotal === null
      ? records
      : records.map((record, index) =>
          index === 0
            ? { ...record, values: { ...record.values, total_factura: declaredTotal } }
            : record,
        );

  const [first, ...rest] = withTotal;
  return {
    records: [{ ...first!, notices }, ...rest],
    notices,
  };
}
