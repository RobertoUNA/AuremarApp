import { describe, expect, it } from 'vitest';
import {
  detectInvoiceLayout,
  extractInvoiceLayoutRecords,
  type InvoiceLayoutContext,
} from '../domain/invoice-layout';
import type { Cell } from '../domain/template';

const HEADER = [
  'Producto',
  'Código de barras',
  'Cantidad',
  'Precio unitario (USD)',
  'Subtotal (USD)',
  'Observaciones',
  'Tasa de tax',
  'Tax (USD)',
  'Total con tax (USD)',
];

function sheet(lines: Cell[][]): Cell[][] {
  return [
    ['Factura 1'],
    ['Tienda', 'Grove Central'],
    ['Fecha', '2026-11-28'],
    ['Referencia', 'INV-1001'],
    [],
    HEADER,
    ...lines,
  ];
}

const context: InvoiceLayoutContext = {
  sheetName: 'Factura 1',
  fileName: 'Factura_1.xlsx',
  today: new Date(Date.UTC(2026, 11, 5, 8)),
};

describe('Feature: lectura de facturas humanas en Excel', () => {
  it('Given una hoja con título y metadatos, When la detecto, Then encuentra la tabla de productos', () => {
    const rows = sheet([
      ['Vaseline .25', '037131315', 1, 3.19, 3.19, '', 0.07, 0.22, 3.41],
    ]);
    const detection = detectInvoiceLayout(rows);
    expect(detection).not.toBeNull();
    expect(detection!.headerIndex).toBe(5);
    expect(detection!.columns.get('producto')).toBe(0);
    expect(detection!.columns.get('barcode')).toBe(1);
    expect(detection!.columns.get('cantidad')).toBe(2);
    expect(detection!.columns.get('costo_unitario')).toBe(3);
    expect(detection!.columns.get('impuesto_pct')).toBe(6);
    expect(detection!.columns.get('total_linea')).toBe(8);
  });

  it('Given una factura en USD, When la extraigo, Then normaliza metadatos, tax y total declarado', () => {
    const rows = sheet([
      ['Vaseline .25', '037131315', 1, 3.19, 3.19, '', 0.07, 0.22, 3.41],
      ['eos', '037130550', 2, 6.99, 13.98, '', 0, 0, 13.98],
      ['Nota', '', '', '', '', '', '', '', ''],
      ['TOTAL', '', '', '', '', '', '', '', 17.39],
    ]);
    const detection = detectInvoiceLayout(rows)!;
    const result = extractInvoiceLayoutRecords(rows, detection, context);

    expect(result.records).toHaveLength(2);
    expect(result.notices).toEqual([]);

    const [first, second] = result.records;
    expect(first!.values).toMatchObject({
      numero_factura: 'Factura 1',
      proveedor: 'Grove Central',
      moneda: 'USD',
      producto: 'Vaseline .25',
      barcode: '037131315',
      cantidad: 1,
      costo_unitario: 3.19,
      impuesto_pct: 7,
      impuesto_incluido: false,
      destino: 'inventario',
      total_factura: 17.39,
    });
    expect(first!.values.fecha).toBeInstanceOf(Date);
    expect((first!.values.fecha as Date).toISOString().slice(0, 10)).toBe('2026-11-28');
    expect(second!.values).toMatchObject({
      producto: 'eos',
      barcode: '037130550',
      cantidad: 2,
      impuesto_pct: 0,
    });
    expect(second!.values.total_factura).toBeUndefined();
  });

  it('Given códigos de barras ilegibles, When los extraigo, Then los omito y agrego un aviso', () => {
    const rows = sheet([
      ['Vaseline', '052050?01', 1, 3.49, 3.49, '', 0, 0, 3.49],
      ['Crema', 'Parcialmente ilegible', 1, 2, 2, '', 0, 0, 2],
    ]);
    const detection = detectInvoiceLayout(rows)!;
    const result = extractInvoiceLayoutRecords(rows, detection, context);

    expect(result.records).toHaveLength(2);
    expect(result.records[0]!.values.barcode).toBeNull();
    expect(result.records[1]!.values.barcode).toBeNull();
    expect(result.notices).toEqual([
      'Se ignoraron 2 código(s) de barras ilegibles o con longitud atípica; asígnalos manualmente si aplica.',
    ]);
  });

  it('Given una fecha no indicada, When la extraigo, Then usa hoy y avisa para editar la cabecera', () => {
    const rows = sheet([
      ['Vaseline', '037131315', 1, 3.19, 3.19, '', 0, 0, 3.19],
    ]);
    rows[2] = ['Fecha', 'No indicada'];
    const detection = detectInvoiceLayout(rows)!;
    const result = extractInvoiceLayoutRecords(rows, detection, context);

    expect((result.records[0]!.values.fecha as Date).toISOString().slice(0, 10)).toBe('2026-12-05');
    expect(result.notices.some((notice) => notice.includes('fecha de la factura'))).toBe(true);
  });

  it('Given una hoja sin tabla de productos, When la detecto, Then no hay layout', () => {
    const rows: Cell[][] = [
      ['Resumen de compras'],
      ['Producto', 'Cantidad'],
      ['Vela', 1],
    ];
    expect(detectInvoiceLayout(rows)).toBeNull();
  });
});
