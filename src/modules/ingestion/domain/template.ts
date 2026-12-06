import { normalizeText } from './normalize';

/** Celda ya leída de CSV (string) o de .xlsx (string | number | Date | boolean). */
export type Cell = string | number | boolean | Date | null | undefined;

export const TEMPLATE_COLUMNS = [
  'numero_factura',
  'fecha',
  'proveedor',
  'moneda',
  'producto',
  'barcode',
  'sku',
  'cantidad',
  'costo_unitario',
  'impuesto_pct',
  'impuesto_incluido',
  'destino',
  'linea',
  'categoria',
  'marca',
  'presentacion',
  'precio_venta_con_iva',
  'categoria_gasto',
  'metodo_pago',
  'total_factura',
  'notas',
] as const;

export type TemplateColumn = (typeof TEMPLATE_COLUMNS)[number];

export const REQUIRED_COLUMNS: readonly TemplateColumn[] = [
  'numero_factura',
  'fecha',
  'moneda',
  'producto',
  'cantidad',
  'costo_unitario',
  'destino',
];

const HEADER_ALIASES: Record<string, TemplateColumn> = {
  factura: 'numero_factura',
  numero_de_factura: 'numero_factura',
  no_factura: 'numero_factura',
  nro_factura: 'numero_factura',
  codigo_de_barras: 'barcode',
  codigo_barras: 'barcode',
  ean: 'barcode',
  nombre: 'producto',
  nombre_producto: 'producto',
  descripcion: 'producto',
  costo: 'costo_unitario',
  precio_compra: 'costo_unitario',
  costo_base: 'costo_unitario',
  impuesto: 'impuesto_pct',
  tax: 'impuesto_pct',
  tax_incluido: 'impuesto_incluido',
  linea_producto: 'linea',
  tipo: 'categoria',
  total: 'total_factura',
};

export function normalizeHeader(header: string): TemplateColumn | null {
  const key = normalizeText(header).replace(/ /g, '_');
  if ((TEMPLATE_COLUMNS as readonly string[]).includes(key)) return key as TemplateColumn;
  return HEADER_ALIASES[key] ?? null;
}

export interface RawRecord {
  /** Número de fila en el archivo (1 = encabezado). */
  readonly rowNumber: number;
  readonly values: Partial<Record<TemplateColumn, Cell>>;
  /** Avisos no bloqueantes detectados al adaptar layouts de factura. */
  readonly notices?: readonly string[];
}

export interface RecordsResult {
  readonly records: readonly RawRecord[];
  readonly fileErrors: readonly string[];
  readonly ignoredColumns: readonly string[];
}

function isBlank(cell: Cell): boolean {
  return cell === null || cell === undefined || (typeof cell === 'string' && cell.trim() === '');
}

/** Convierte filas crudas (primera fila = encabezados) en registros por columna conocida. */
export function rowsToRecords(rows: readonly (readonly Cell[])[]): RecordsResult {
  const [headerRow, ...dataRows] = rows;
  if (!headerRow) {
    return { records: [], fileErrors: ['El archivo está vacío.'], ignoredColumns: [] };
  }

  const columnIndex = new Map<TemplateColumn, number>();
  const ignoredColumns: string[] = [];
  const fileErrors: string[] = [];

  headerRow.forEach((header, index) => {
    const text = typeof header === 'string' ? header : header === null || header === undefined ? '' : String(header);
    if (text.trim() === '') return;
    const column = normalizeHeader(text);
    if (!column) {
      ignoredColumns.push(text.trim());
    } else if (columnIndex.has(column)) {
      fileErrors.push(`La columna "${column}" aparece repetida.`);
    } else {
      columnIndex.set(column, index);
    }
  });

  const missing = REQUIRED_COLUMNS.filter((column) => !columnIndex.has(column));
  if (missing.length > 0) {
    fileErrors.push(`Faltan columnas obligatorias: ${missing.join(', ')}.`);
  }
  if (fileErrors.length > 0) return { records: [], fileErrors, ignoredColumns };

  const records: RawRecord[] = [];
  dataRows.forEach((row, offset) => {
    if (row.every(isBlank)) return;
    const values: Partial<Record<TemplateColumn, Cell>> = {};
    for (const [column, index] of columnIndex) {
      const cell = row[index];
      values[column] = isBlank(cell) ? null : cell;
    }
    records.push({ rowNumber: offset + 2, values });
  });

  return { records, fileErrors, ignoredColumns };
}
