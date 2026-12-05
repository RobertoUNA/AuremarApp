import { describe, expect, it } from 'vitest';
import { parseCsv } from '../domain/csv';
import { computeLineCost } from '../domain/cost';
import { matchProduct, nameSimilarity, type CatalogCandidate } from '../domain/match';
import {
  neutralizeSpreadsheetFormula,
  normalizeInvoiceNumber,
  parseBarcode,
  parseBoolean,
  parseDate,
  parseDecimal,
  parseInteger,
  parsePercentToBps,
} from '../domain/normalize';
import {
  computePriceAlert,
  detectBatchPriceConflicts,
} from '../domain/price-alert';
import { buildStaging, type StagingContext } from '../domain/staging';
import { rowsToRecords } from '../domain/template';

const value = <T>(result: { ok: true; value: T } | { ok: false; message: string }): T => {
  if (!result.ok) throw new Error(result.message);
  return result.value;
};

describe('Dado números en formato es-CR', () => {
  it('Cuando uso coma o punto decimal, entonces normaliza a punto', () => {
    expect(value(parseDecimal('1250,50'))).toBe('1250.50');
    expect(value(parseDecimal('1250.50'))).toBe('1250.50');
    expect(value(parseDecimal('₡ 12.500,75'))).toBe('12500.75');
    expect(value(parseDecimal('1,250.50'))).toBe('1250.50');
    expect(value(parseDecimal('1.250.000'))).toBe('1250000');
    expect(value(parseDecimal(12.5))).toBe('12.5');
  });

  it('Cuando el valor es ambiguo, entonces lo rechaza en vez de adivinar', () => {
    expect(parseDecimal('1.250').ok).toBe(false);
    expect(parseDecimal('1,250').ok).toBe(false);
    expect(parseDecimal('abc').ok).toBe(false);
    expect(parseDecimal('').ok).toBe(false);
    expect(parseDecimal('1.2.3').ok).toBe(false);
  });

  it('Cuando es un número de Excel con 3 decimales, entonces no es ambiguo', () => {
    expect(value(parseDecimal(1.255))).toBe('1.255');
  });

  it('Cuando leo cantidades, entonces exige enteros', () => {
    expect(value(parseInteger('3'))).toBe(3);
    expect(value(parseInteger(4))).toBe(4);
    expect(parseInteger('2,5').ok).toBe(false);
  });

  it('Cuando leo impuestos, entonces convierte a puntos base', () => {
    expect(value(parsePercentToBps('7'))).toBe(700);
    expect(value(parsePercentToBps('7%'))).toBe(700);
    expect(value(parsePercentToBps('13,5'))).toBe(1350);
    expect(value(parsePercentToBps(''))).toBe(0);
    expect(value(parsePercentToBps(null))).toBe(0);
    expect(parsePercentToBps('150').ok).toBe(false);
  });
});

describe('Dado fechas, booleanos, barcodes y facturas', () => {
  it('Cuando la fecha es válida en cualquiera de los formatos, entonces la acepta', () => {
    expect(value(parseDate('2026-11-05')).toISOString().slice(0, 10)).toBe('2026-11-05');
    expect(value(parseDate('05/11/2026')).toISOString().slice(0, 10)).toBe('2026-11-05');
    expect(value(parseDate(46331)).getUTCFullYear()).toBeGreaterThan(2000);
    expect(parseDate('31/02/2026').ok).toBe(false);
    expect(parseDate('hoy').ok).toBe(false);
  });

  it('Cuando leo si/no, entonces los interpreta', () => {
    expect(value(parseBoolean('Sí'))).toBe(true);
    expect(value(parseBoolean('no'))).toBe(false);
    expect(value(parseBoolean(''))).toBe(false);
    expect(parseBoolean('quizás').ok).toBe(false);
  });

  it('Cuando valido barcodes, entonces exige largos EAN/UPC', () => {
    expect(value(parseBarcode('7501031311309'))).toBe('7501031311309');
    expect(value(parseBarcode(' 7501031311309 '))).toBe('7501031311309');
    expect(value(parseBarcode(''))).toBeNull();
    expect(parseBarcode('123').ok).toBe(false);
    expect(parseBarcode('75010313113AB').ok).toBe(false);
  });

  it('Cuando normalizo el número de factura, entonces ignora espacios y mayúsculas', () => {
    expect(normalizeInvoiceNumber('  inv  001 ')).toBe('INV 001');
  });

  it('Cuando exporto texto que parece fórmula, entonces se neutraliza', () => {
    expect(neutralizeSpreadsheetFormula('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(neutralizeSpreadsheetFormula('Vela')).toBe('Vela');
  });
});

describe('Dado un archivo CSV', () => {
  it('Cuando usa punto y coma y comillas, entonces lo parsea', () => {
    const rows = parseCsv('\uFEFFa;b;c\r\n"x;1";"di ""hola""";3\r\n\r\n');
    expect(rows).toEqual([
      ['a', 'b', 'c'],
      ['x;1', 'di "hola"', '3'],
    ]);
  });

  it('Cuando las comillas no cierran, entonces falla', () => {
    expect(() => parseCsv('a,b\n"x,1')).toThrow();
  });
});

describe('Dado el costo por línea', () => {
  it('Cuando el impuesto no está incluido, entonces suma 7 % al costo', () => {
    const cost = computeLineCost({ unitBaseMinor: 1_000_000n, taxBps: 700, taxIncluded: false, quantity: 3 });
    expect(cost.unitTotalMinor).toBe(1_070_000n);
    expect(cost.lineTotalMinor).toBe(3_210_000n);
  });

  it('Cuando el impuesto ya está incluido, entonces conserva el total y lo extrae como dato', () => {
    const cost = computeLineCost({ unitBaseMinor: 1_070_000n, taxBps: 700, taxIncluded: true, quantity: 2 });
    expect(cost.unitTotalMinor).toBe(1_070_000n);
    expect(cost.unitTaxMinor).toBe(70_000n);
    expect(cost.lineTotalMinor).toBe(2_140_000n);
  });

  it('Cuando no hay impuesto, entonces el costo es la base', () => {
    const cost = computeLineCost({ unitBaseMinor: 5_000n, taxBps: 0, taxIncluded: false, quantity: 1 });
    expect(cost.unitTotalMinor).toBe(5_000n);
  });

  it('Cuando redondea, entonces usa half-up por unidad', () => {
    const cost = computeLineCost({ unitBaseMinor: 1_005n, taxBps: 700, taxIncluded: false, quantity: 1 });
    expect(cost.unitTaxMinor).toBe(70n); // 70.35 → 70
    const half = computeLineCost({ unitBaseMinor: 50n, taxBps: 700, taxIncluded: false, quantity: 1 });
    expect(half.unitTaxMinor).toBe(4n); // 3.5 → 4
  });

  it('Cuando la cantidad es inválida, entonces lanza error', () => {
    expect(() => computeLineCost({ unitBaseMinor: 1n, taxBps: 0, taxIncluded: false, quantity: 0 })).toThrow();
  });
});

const catalog: CatalogCandidate[] = [
  { id: 'p1', sku: 'VELA-LAV', name: 'Vela aromática Lavanda 200g', barcode: '7501031311309' },
  { id: 'p2', sku: 'VELA-VAN', name: 'Vela aromática Vainilla 200g', barcode: null },
  { id: 'p3', sku: 'CREMA-ALOE', name: 'Crema corporal Aloe', barcode: null },
];

describe('Dado el match de productos', () => {
  it('Cuando coincide el barcode, entonces asigna con alta confianza', () => {
    const result = matchProduct({ barcode: '7501031311309', sku: null, name: 'Vela Lavanda 200 g' }, catalog);
    expect(result).toMatchObject({ status: 'matched', method: 'barcode', productId: 'p1' });
  });

  it('Cuando el barcode coincide pero el nombre es muy distinto, entonces pide revisión', () => {
    const result = matchProduct({ barcode: '7501031311309', sku: null, name: 'Zapatos deportivos' }, catalog);
    expect(result.status).toBe('needs_review');
    expect(result.productId).toBe('p1');
  });

  it('Cuando coincide el SKU, entonces asigna', () => {
    const result = matchProduct({ barcode: null, sku: 'crema-aloe', name: 'x' }, catalog);
    expect(result).toMatchObject({ status: 'matched', method: 'sku', productId: 'p3' });
  });

  it('Cuando el nombre es igual sin tildes ni mayúsculas, entonces asigna', () => {
    const result = matchProduct({ barcode: null, sku: null, name: 'CREMA CORPORAL ALOE' }, catalog);
    expect(result).toMatchObject({ status: 'matched', method: 'name_exact', productId: 'p3' });
  });

  it('Cuando es similar pero no igual, entonces solo sugiere (nunca asigna solo)', () => {
    const result = matchProduct({ barcode: null, sku: null, name: 'Crema corporal de Aloe vera' }, catalog);
    expect(result.status).toBe('needs_review');
    expect(result.method).toBe('name_fuzzy');
    expect(result.suggestions[0]?.productId).toBe('p3');
  });

  it('Cuando dos productos se parecen igual, entonces no preselecciona ninguno', () => {
    const result = matchProduct({ barcode: null, sku: null, name: 'Vela aromática 200g' }, catalog);
    expect(result.status).toBe('needs_review');
    expect(result.productId).toBeNull();
    expect(result.suggestions.length).toBeGreaterThanOrEqual(2);
  });

  it('Cuando nada se parece, entonces es nuevo', () => {
    const result = matchProduct({ barcode: null, sku: null, name: 'Difusor de bambú' }, catalog);
    expect(result).toMatchObject({ status: 'new', productId: null });
  });

  it('Cuando comparo nombres idénticos, entonces la similitud es 1', () => {
    expect(nameSimilarity('Vela Lavanda', 'vela  lavanda')).toBe(1);
    expect(nameSimilarity('', 'x')).toBe(0);
  });
});

describe('Dado la alerta de precio', () => {
  it('Cuando el costo sube más del 5 %, entonces alerta con el mensaje', () => {
    const alert = computePriceAlert({ currentUnitCostCrcMinor: 112_000n, lastUnitCostCrcMinor: 100_000n });
    expect(alert?.diffBps).toBe(1200);
    expect(alert?.message).toContain('+12,0 %');
  });

  it('Cuando la diferencia es menor o igual al umbral, entonces no alerta', () => {
    expect(computePriceAlert({ currentUnitCostCrcMinor: 105_000n, lastUnitCostCrcMinor: 100_000n })).toBeNull();
    expect(computePriceAlert({ currentUnitCostCrcMinor: 99_000n, lastUnitCostCrcMinor: 100_000n })).toBeNull();
  });

  it('Cuando el costo baja más del umbral, entonces también alerta', () => {
    expect(computePriceAlert({ currentUnitCostCrcMinor: 80_000n, lastUnitCostCrcMinor: 100_000n })?.diffBps).toBe(-2000);
  });

  it('Cuando no hay historial, entonces no alerta', () => {
    expect(computePriceAlert({ currentUnitCostCrcMinor: 80_000n, lastUnitCostCrcMinor: 0n })).toBeNull();
    expect(computePriceAlert({ currentUnitCostCrcMinor: 80_000n, lastUnitCostCrcMinor: null })).toBeNull();
  });

  it('Cuando el mismo producto tiene precios distintos en el lote, entonces alerta en ambas líneas', () => {
    const alerts = detectBatchPriceConflicts([
      { key: 'a', productId: 'p1', unitCostCrcMinor: 100_000n },
      { key: 'b', productId: 'p1', unitCostCrcMinor: 120_000n },
      { key: 'c', productId: 'p2', unitCostCrcMinor: 50_000n },
    ]);
    expect([...alerts.keys()].sort()).toEqual(['a', 'b']);
  });
});

const context: StagingContext = {
  products: [
    { ...catalog[0]!, lastUnitCostCrcMinor: 1_000_000n },
    { ...catalog[1]!, lastUnitCostCrcMinor: 0n },
    { ...catalog[2]!, lastUnitCostCrcMinor: 500_000n },
  ],
  existingInvoiceRefs: new Set(['F-OLD']),
  collections: [
    { code: 'HOME', label: 'AUREMAR · HOME' },
    { code: 'BODY', label: 'AUREMAR · BODY' },
  ],
  productTypes: [{ code: 'VELA', label: 'Vela' }],
  usdExchangeRate: '510',
};

const HEADERS = [
  'numero_factura', 'fecha', 'moneda', 'producto', 'cantidad', 'costo_unitario', 'destino',
  'barcode', 'impuesto_pct', 'impuesto_incluido', 'linea', 'categoria_gasto', 'precio_venta_con_iva', 'total_factura',
];

function build(rows: Record<string, string>[], ctx: StagingContext = context) {
  const table = [HEADERS, ...rows.map((row) => HEADERS.map((header) => row[header] ?? ''))];
  const { records, fileErrors } = rowsToRecords(table);
  expect(fileErrors).toEqual([]);
  return buildStaging(records, ctx);
}

const base = { numero_factura: 'F-100', fecha: '2026-11-05', moneda: 'CRC', destino: 'inventario' };

describe('Dado el armado de staging', () => {
  it('Cuando falta una columna obligatoria, entonces es error de archivo', () => {
    const result = rowsToRecords([['numero_factura', 'fecha'], ['F-1', '2026-01-01']]);
    expect(result.fileErrors[0]).toContain('Faltan columnas obligatorias');
  });

  it('Cuando los encabezados traen alias y acentos, entonces los reconoce', () => {
    const result = rowsToRecords([
      ['Número de factura', 'Fecha', 'Moneda', 'Nombre', 'Cantidad', 'Costo', 'Destino', 'Código de barras'],
      ['F-1', '2026-01-01', 'CRC', 'Algo', '1', '100', 'inventario', ''],
    ]);
    expect(result.fileErrors).toEqual([]);
    expect(result.records[0]?.values.producto).toBe('Algo');
  });

  it('Cuando una factura tiene dos líneas con 7 %, entonces suma el costo completo', () => {
    const { invoices, rowErrors } = build([
      { ...base, producto: 'Crema corporal Aloe', cantidad: '2', costo_unitario: '5000', impuesto_pct: '7', impuesto_incluido: 'no' },
      { ...base, producto: 'Vela aromática Lavanda 200g', cantidad: '1', costo_unitario: '10000', impuesto_pct: '0' },
    ]);
    expect(rowErrors).toEqual([]);
    expect(invoices).toHaveLength(1);
    expect(invoices[0]?.computedTotalMinor).toBe(2n * 535_000n + 1_000_000n);
    expect(invoices[0]?.lines.every((line) => line.matchStatus === 'matched')).toBe(true);
  });

  it('Cuando el total declarado no cuadra, entonces avisa sin bloquear', () => {
    const { invoices } = build([
      { ...base, producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '5000', total_factura: '9999' },
    ]);
    expect(invoices[0]?.issues.map((issue) => issue.code)).toContain('cuadre');
    expect(invoices[0]?.issues.every((issue) => issue.severity === 'warning')).toBe(true);
  });

  it('Cuando la factura ya existe, entonces queda bloqueada como duplicada', () => {
    const { invoices } = build([
      { ...base, numero_factura: ' f-old ', producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    expect(invoices[0]?.status).toBe('blocked_duplicate');
    expect(invoices[0]?.issues[0]?.code).toBe('factura_duplicada');
  });

  it('Cuando el mismo número trae cabeceras distintas, entonces es error de la factura', () => {
    const { invoices } = build([
      { ...base, producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '5000' },
      { ...base, fecha: '2026-11-06', producto: 'Vela aromática Lavanda 200g', cantidad: '1', costo_unitario: '9000' },
    ]);
    expect(invoices[0]?.issues.map((issue) => issue.code)).toContain('cabecera_inconsistente');
  });

  it('Cuando el costo sube 12 % frente al último, entonces la línea queda con alerta bloqueante', () => {
    const { invoices } = build([
      { ...base, producto: 'Vela aromática Lavanda 200g', cantidad: '1', costo_unitario: '11200' },
    ]);
    const line = invoices[0]!.lines[0]!;
    expect(line.priceAlert?.diffBps).toBe(1200);
    expect(line.issues.map((issue) => issue.code)).toContain('precio_distinto');
  });

  it('Cuando el mismo producto viene a precios distintos en dos facturas, entonces alerta en ambas', () => {
    const { invoices } = build([
      { ...base, numero_factura: 'F-1', producto: 'Vela aromática Vainilla 200g', cantidad: '1', costo_unitario: '8000' },
      { ...base, numero_factura: 'F-2', producto: 'Vela aromática Vainilla 200g', cantidad: '1', costo_unitario: '9500' },
    ]);
    for (const invoice of invoices) {
      expect(invoice.lines[0]?.issues.map((issue) => issue.code)).toContain('precio_distinto_lote');
    }
  });

  it('Cuando es una factura en USD, entonces congela el tipo de cambio y compara en colones', () => {
    const { invoices } = build([
      { ...base, moneda: 'USD', producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '9.80' },
    ]);
    expect(invoices[0]?.exchangeRateUsed).toBe('510.0000');
    // 9.80 USD × 510 = ₡4 998 vs último ₡5 000 → dentro del umbral
    expect(invoices[0]?.lines[0]?.priceAlert).toBeNull();
  });

  it('Cuando es USD y no hay tipo de cambio, entonces es error de la factura', () => {
    const { invoices } = build(
      [{ ...base, moneda: 'USD', producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '9' }],
      { ...context, usdExchangeRate: null },
    );
    expect(invoices[0]?.issues.map((issue) => issue.code)).toContain('sin_tipo_cambio');
  });

  it('Cuando el producto es nuevo sin línea, entonces es error editable; con línea y precio queda activo', () => {
    const sinLinea = build([{ ...base, producto: 'Difusor de bambú', cantidad: '1', costo_unitario: '3000' }]);
    expect(sinLinea.invoices[0]?.lines[0]?.issues.map((issue) => issue.code)).toContain('linea_requerida');

    const completo = build([
      { ...base, producto: 'Difusor de bambú', cantidad: '1', costo_unitario: '3000', linea: 'home', precio_venta_con_iva: '9000' },
    ]);
    const draft = completo.invoices[0]!.lines[0]!.newProductDraft!;
    expect(draft.collectionCode).toBe('HOME');
    expect(draft.status).toBe('active');
    expect(draft.priceGrossMajor).toBe('9000');
    expect(draft.sku).toBe('DIFUSOR-DE-BAMBU');
  });

  it('Cuando el producto nuevo no trae precio, entonces queda en borrador con aviso', () => {
    const { invoices } = build([
      { ...base, producto: 'Difusor de bambú', cantidad: '1', costo_unitario: '3000', linea: 'HOME' },
    ]);
    const line = invoices[0]!.lines[0]!;
    expect(line.newProductDraft?.status).toBe('draft');
    expect(line.issues.map((issue) => issue.code)).toContain('pendiente_precio');
  });

  it('Cuando el producto nuevo se repite en el lote, entonces comparte SKU', () => {
    const { invoices } = build([
      { ...base, numero_factura: 'F-1', producto: 'Difusor de bambú', cantidad: '1', costo_unitario: '3000', linea: 'HOME' },
      { ...base, numero_factura: 'F-2', producto: 'Difusor de bambú', cantidad: '2', costo_unitario: '3000', linea: 'HOME' },
    ]);
    expect(invoices[0]?.lines[0]?.newProductDraft?.sku).toBe(invoices[1]?.lines[0]?.newProductDraft?.sku);
  });

  it('Cuando la línea es personal, entonces no se compara ni se matchea pero suma al total de la factura', () => {
    const { invoices } = build([
      { ...base, destino: 'personal', producto: 'Chocolates', cantidad: '2', costo_unitario: '1500' },
      { ...base, producto: 'Crema corporal Aloe', cantidad: '1', costo_unitario: '5000' },
    ]);
    const personal = invoices[0]!.lines[0]!;
    expect(personal.destination).toBe('personal');
    expect(personal.productId).toBeNull();
    expect(personal.issues).toEqual([]);
    expect(invoices[0]?.computedTotalMinor).toBe(300_000n + 500_000n);
  });

  it('Cuando es gasto operativo, entonces exige categoría y usa método de pago "other" por defecto', () => {
    const sin = build([{ ...base, destino: 'gasto_operativo', producto: 'Cajas', cantidad: '10', costo_unitario: '200' }]);
    expect(sin.rowErrors[0]?.field).toBe('categoria_gasto');

    const con = build([
      { ...base, destino: 'gasto operativo', producto: 'Cajas', cantidad: '10', costo_unitario: '200', categoria_gasto: 'Empaque' },
    ]);
    const line = con.invoices[0]!.lines[0]!;
    expect(line.expenseCategory).toBe('packaging');
    expect(line.expensePaymentMethod).toBe('other');
  });

  it('Cuando hay filas con errores de formato, entonces no crea facturas y reporta fila y campo', () => {
    const { invoices, rowErrors } = build([
      { ...base, producto: 'Crema corporal Aloe', cantidad: '1.5', costo_unitario: '1.250' },
      { ...base, producto: '', cantidad: '1', costo_unitario: '100', destino: 'otro' },
    ]);
    expect(invoices).toEqual([]);
    expect(rowErrors.map((error) => `${error.rowNumber}:${error.field}`)).toEqual([
      '2:cantidad',
      '2:costo_unitario',
      '3:producto',
      '3:destino',
    ]);
  });
});
