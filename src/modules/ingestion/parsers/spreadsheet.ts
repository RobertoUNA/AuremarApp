import { createHash } from 'node:crypto';
import readXlsxFile from 'read-excel-file/node';
import { parseCsv } from '../domain/csv';
import {
  detectInvoiceLayout,
  extractInvoiceLayoutRecords,
} from '../domain/invoice-layout';
import { normalizeText } from '../domain/normalize';
import {
  normalizeHeader,
  REQUIRED_COLUMNS,
  rowsToRecords,
  type Cell,
  type RawRecord,
  type TemplateColumn,
} from '../domain/template';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export type SpreadsheetFormat = 'csv' | 'xlsx';

export interface ParsedSpreadsheet {
  readonly format: SpreadsheetFormat;
  readonly fileSha256: string;
  readonly records: readonly RawRecord[];
  readonly fileErrors: readonly string[];
  readonly ignoredColumns: readonly string[];
}

export class UnsupportedSpreadsheetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedSpreadsheetError';
  }
}

interface SheetData {
  readonly name: string;
  readonly rows: readonly (readonly Cell[])[];
}

interface ExtractionResult {
  readonly records: RawRecord[];
  readonly fileErrors: readonly string[];
  readonly ignoredColumns: readonly string[];
}

function detectFormat(filename: string): SpreadsheetFormat {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xlsm') || lower.endsWith('.xls')) {
    throw new UnsupportedSpreadsheetError(
      'Por seguridad no se admiten archivos .xls ni .xlsm (con macros). Guarda el archivo como .xlsx o .csv.',
    );
  }
  throw new UnsupportedSpreadsheetError('Formato no soportado. Sube un archivo .xlsx o .csv.');
}

function hasZipSignature(buffer: Buffer): boolean {
  return (
    buffer.length >= 4 &&
    buffer[0] === 0x50 && // P
    buffer[1] === 0x4b && // K
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  );
}

function cellText(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  return cell instanceof Date ? cell.toISOString() : String(cell);
}

function recognizedColumns(row: readonly Cell[]): Set<TemplateColumn> {
  const present = new Set<TemplateColumn>();
  for (const cell of row) {
    const text = cellText(cell).trim();
    if (text === '') continue;
    const column = normalizeHeader(text);
    if (column) present.add(column);
  }
  return present;
}

function findTemplateHeader(rows: readonly (readonly Cell[])[]): number | null {
  for (let index = 0; index < rows.length; index += 1) {
    const present = recognizedColumns(rows[index] ?? []);
    if (REQUIRED_COLUMNS.every((column) => present.has(column))) return index;
  }
  return null;
}

/** Fila que "pretende" ser plantilla (aunque le falten columnas obligatorias). */
function findTemplateIntent(rows: readonly (readonly Cell[])[]): number | null {
  for (let index = 0; index < rows.length; index += 1) {
    const present = recognizedColumns(rows[index] ?? []);
    if (present.has('numero_factura') || (present.has('moneda') && present.has('destino'))) {
      return index;
    }
  }
  return null;
}

function isSummarySheet(sheet: SheetData): boolean {
  const key = normalizeText(sheet.name);
  if (key.includes('resumen') || key.includes('summary')) return true;
  const first = sheet.rows[0]?.[0];
  const text = typeof first === 'string' ? normalizeText(first) : '';
  return text.includes('resumen de compras') || text.includes('summary');
}

function extractSheet(sheet: SheetData, filename: string, today: Date): ExtractionResult {
  const templateHeader = findTemplateHeader(sheet.rows);
  if (templateHeader !== null) {
    const result = rowsToRecords(sheet.rows.slice(templateHeader));
    return {
      records: result.records.map((record) => ({
        ...record,
        rowNumber: record.rowNumber + templateHeader,
      })),
      fileErrors: result.fileErrors,
      ignoredColumns: result.ignoredColumns,
    };
  }

  const templateIntent = findTemplateIntent(sheet.rows);
  if (templateIntent !== null) {
    const result = rowsToRecords(sheet.rows.slice(templateIntent));
    return { records: [], fileErrors: result.fileErrors, ignoredColumns: result.ignoredColumns };
  }

  const layout = detectInvoiceLayout(sheet.rows);
  if (layout) {
    const extracted = extractInvoiceLayoutRecords(sheet.rows, layout, {
      sheetName: sheet.name,
      fileName: filename,
      today,
    });
    return { records: [...extracted.records], fileErrors: [], ignoredColumns: [] };
  }

  return { records: [], fileErrors: [], ignoredColumns: [] };
}

function extractRecords(sheets: readonly SheetData[], filename: string): ExtractionResult {
  const records: RawRecord[] = [];
  const fileErrors: string[] = [];
  const ignoredColumns: string[] = [];
  const today = new Date();

  for (const sheet of sheets) {
    if (isSummarySheet(sheet)) continue;
    const result = extractSheet(sheet, filename, today);
    records.push(...result.records);
    fileErrors.push(...result.fileErrors);
    ignoredColumns.push(...result.ignoredColumns);
  }

  if (records.length === 0 && fileErrors.length === 0) {
    fileErrors.push(
      'No se reconocieron filas de productos. Usa la plantilla de importación o un archivo de factura con columnas Producto, Cantidad y Precio unitario.',
    );
  }

  return { records, fileErrors, ignoredColumns };
}

/**
 * Lee un archivo .xlsx o .csv desde un Buffer, valida tamaño y firma,
 * extrae solo valores (nunca ejecuta fórmulas) y devuelve registros normalizados.
 * Soporta la plantilla estricta y hojas de factura con título/metadatos.
 */
export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  filename: string,
): Promise<ParsedSpreadsheet> {
  if (buffer.length === 0) {
    throw new UnsupportedSpreadsheetError('El archivo está vacío.');
  }
  if (buffer.length > MAX_IMPORT_FILE_BYTES) {
    throw new UnsupportedSpreadsheetError('El archivo supera el límite máximo de 5 MB.');
  }

  const format = detectFormat(filename);
  const fileSha256 = createHash('sha256').update(buffer).digest('hex');

  let sheets: SheetData[];
  if (format === 'csv') {
    const text = buffer.toString('utf8');
    try {
      sheets = [{ name: filename, rows: parseCsv(text) }];
    } catch (error) {
      return {
        format,
        fileSha256,
        records: [],
        fileErrors: [error instanceof Error ? error.message : 'No se pudo leer el CSV.'],
        ignoredColumns: [],
      };
    }
  } else {
    if (!hasZipSignature(buffer)) {
      throw new UnsupportedSpreadsheetError(
        'El archivo .xlsx no parece ser una hoja de cálculo válida.',
      );
    }
    try {
      const workbook = await readXlsxFile(buffer);
      sheets = workbook.map((sheet) => ({
        name: sheet.sheet,
        rows: sheet.data.map((row) => row.map((cell) => cell as Cell)),
      }));
    } catch {
      return {
        format,
        fileSha256,
        records: [],
        fileErrors: ['No se pudo leer el archivo .xlsx. Verifica que no esté protegido ni dañado.'],
        ignoredColumns: [],
      };
    }
  }

  const { records, fileErrors, ignoredColumns } = extractRecords(sheets, filename);
  return { format, fileSha256, records, fileErrors, ignoredColumns };
}
