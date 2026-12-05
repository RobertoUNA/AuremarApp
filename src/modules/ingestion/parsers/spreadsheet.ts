import { createHash } from 'node:crypto';
import { readSheet } from 'read-excel-file/node';
import { parseCsv } from '../domain/csv';
import { rowsToRecords, type Cell, type RawRecord } from '../domain/template';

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

/**
 * Lee un archivo .xlsx o .csv desde un Buffer, valida tamaño y firma,
 * extrae solo valores (nunca ejecuta fórmulas) y devuelve registros normalizados.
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

  let rows: Cell[][];
  if (format === 'csv') {
    const text = buffer.toString('utf8');
    try {
      rows = parseCsv(text);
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
      const sheetRows = await readSheet(buffer);
      rows = sheetRows.map((row) => row.map((cell) => cell as Cell));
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

  const { records, fileErrors, ignoredColumns } = rowsToRecords(rows);
  return { format, fileSha256, records, fileErrors, ignoredColumns };
}
