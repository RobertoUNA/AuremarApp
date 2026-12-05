import { neutralizeSpreadsheetFormula } from '../domain/normalize';
import { TEMPLATE_COLUMNS, type TemplateColumn } from '../domain/template';

function escapeCsvCell(value: string): string {
  const safe = neutralizeSpreadsheetFormula(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

const EXAMPLE_ROWS: readonly Partial<Record<TemplateColumn, string>>[] = [
  {
    numero_factura: 'FAC-0001',
    fecha: '2026-11-05',
    proveedor: '',
    moneda: 'CRC',
    producto: 'Producto de ejemplo 200ml',
    barcode: '7501031311309',
    sku: '',
    cantidad: '3',
    costo_unitario: '5000',
    impuesto_pct: '7',
    impuesto_incluido: 'no',
    destino: 'inventario',
    linea: 'HOME',
    categoria: '',
    marca: '',
    presentacion: '200 ml',
    precio_venta_con_iva: '11500',
    categoria_gasto: '',
    metodo_pago: '',
    total_factura: '18050',
    notas: 'Ejemplo de compra de inventario con 7% de impuesto',
  },
  {
    numero_factura: 'FAC-0001',
    fecha: '2026-11-05',
    proveedor: '',
    moneda: 'CRC',
    producto: 'Cajas de empaque',
    barcode: '',
    sku: '',
    cantidad: '10',
    costo_unitario: '200',
    impuesto_pct: '0',
    impuesto_incluido: 'no',
    destino: 'gasto_operativo',
    linea: '',
    categoria: '',
    marca: '',
    presentacion: '',
    precio_venta_con_iva: '',
    categoria_gasto: 'packaging',
    metodo_pago: 'other',
    total_factura: '18050',
    notas: 'Ejemplo de gasto operativo en la misma factura',
  },
];

/**
 * Genera la plantilla oficial en CSV UTF-8 con BOM (abre directo en Excel con tildes intactas).
 */
export function buildTemplateCsv(options: { includeExamples?: boolean } = {}): string {
  const includeExamples = options.includeExamples ?? true;
  const lines: string[] = [TEMPLATE_COLUMNS.join(',')];

  if (includeExamples) {
    for (const row of EXAMPLE_ROWS) {
      lines.push(TEMPLATE_COLUMNS.map((col) => escapeCsvCell(row[col] ?? '')).join(','));
    }
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
