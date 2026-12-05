/**
 * Normalizadores puros para datos de plantilla (CSV/Excel).
 * Sin I/O ni dependencias: todo se prueba con Vitest.
 */

export type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
const fail = <T>(message: string): ParseResult<T> => ({ ok: false, message });

/** Minúsculas, sin tildes, sin puntuación y con espacios colapsados. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Número de factura normalizado: trim, espacios colapsados y mayúsculas (igual que el índice SQL). */
export function normalizeInvoiceNumber(input: string): string {
  return input.trim().replace(/\s+/g, ' ').toUpperCase();
}

/**
 * Convierte un valor de celda a decimal canónico con punto ("1250.50").
 * - number: se toma literal (las celdas numéricas de Excel no son ambiguas).
 * - string: acepta `.` o `,` como decimal y el otro como miles. Un valor con un
 *   único separador seguido de exactamente 3 dígitos (p. ej. "1.250") es ambiguo
 *   y se rechaza en lugar de adivinar.
 */
export function parseDecimal(input: string | number): ParseResult<string> {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return fail('El número no es válido.');
    const text = String(input);
    if (/e/i.test(text)) return fail('El número es demasiado grande o pequeño.');
    return ok(text);
  }

  let text = input.trim().replace(/[₡$\s]/g, '');
  if (text === '') return fail('El valor está vacío.');

  let sign = '';
  if (text.startsWith('-')) {
    sign = '-';
    text = text.slice(1);
  }
  if (!/^[0-9.,]+$/.test(text) || !/[0-9]/.test(text)) {
    return fail(`"${input}" no es un número válido.`);
  }

  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');
  let decimalSep: '.' | ',' | null = null;

  if (lastDot >= 0 && lastComma >= 0) {
    decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    const [intPart = '', fracPart = ''] = text.split(decimalSep);
    if (text.split(decimalSep).length > 2 || fracPart.includes(thousandsSep)) {
      return fail(`"${input}" no es un número válido.`);
    }
    if (!isValidThousands(intPart, thousandsSep)) return fail(`"${input}" no es un número válido.`);
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = text.split(sep);
    if (parts.length > 2) {
      // Varios separadores iguales: solo válidos como miles ("1.250.000").
      if (!isValidThousands(text, sep)) return fail(`"${input}" no es un número válido.`);
    } else {
      const frac = parts[1] ?? '';
      if (frac.length === 3) {
        return fail(`"${input}" es ambiguo (¿miles o decimales?). Escríbelo sin separador de miles.`);
      }
      decimalSep = sep;
    }
  }

  let canonical: string;
  if (decimalSep) {
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    const [intPart = '', fracPart = ''] = text.split(decimalSep);
    canonical = `${intPart.split(thousandsSep).join('')}.${fracPart}`;
  } else {
    const sep = lastDot >= 0 ? '.' : lastComma >= 0 ? ',' : null;
    canonical = sep ? text.split(sep).join('') : text;
  }

  if (canonical.startsWith('.')) canonical = `0${canonical}`;
  if (canonical.endsWith('.')) canonical = canonical.slice(0, -1);
  return ok(`${sign}${canonical}`);
}

function isValidThousands(intPart: string, sep: string): boolean {
  const groups = intPart.split(sep);
  const [first = '', ...rest] = groups;
  return (
    first.length >= 1 && first.length <= 3 && rest.every((group) => group.length === 3)
  );
}

/** Entero positivo o cero (cantidades). */
export function parseInteger(input: string | number): ParseResult<number> {
  const decimal = parseDecimal(input);
  if (!decimal.ok) return decimal;
  if (!/^-?\d+(\.0+)?$/.test(decimal.value)) return fail('Debe ser un número entero.');
  const value = Number(decimal.value.split('.')[0]);
  if (!Number.isSafeInteger(value)) return fail('El número es demasiado grande.');
  return ok(value);
}

/** Porcentaje (0–100, hasta 2 decimales) a puntos base. Vacío = 0. */
export function parsePercentToBps(input: string | number | null | undefined): ParseResult<number> {
  if (input === null || input === undefined || (typeof input === 'string' && input.trim() === '')) {
    return ok(0);
  }
  const cleaned = typeof input === 'string' ? input.replace('%', '') : input;
  const decimal = parseDecimal(cleaned);
  if (!decimal.ok) return decimal;
  const match = /^(\d+)(?:\.(\d{1,2})\d*)?$/.exec(decimal.value);
  if (!match) return fail('El porcentaje no es válido.');
  const bps = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (bps > 10_000) return fail('El porcentaje no puede superar 100.');
  return ok(bps);
}

/** Acepta YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, un Date o un serial de Excel. Devuelve mediodía UTC. */
export function parseDate(input: string | number | Date): ParseResult<Date> {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? fail('La fecha no es válida.') : ok(input);
  }
  if (typeof input === 'number') {
    if (input < 20_000 || input > 80_000) return fail('La fecha no es válida.');
    return ok(new Date(Date.UTC(1899, 11, 30) + Math.floor(input) * 86_400_000 + 12 * 3_600_000));
  }
  const text = input.trim();
  let year: number;
  let month: number;
  let day: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) {
    [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    if (!match) return fail(`"${input}" no es una fecha válida (usa AAAA-MM-DD o DD/MM/AAAA).`);
    [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return fail(`"${input}" no es una fecha real.`);
  }
  return ok(date);
}

/** si/no/true/false/1/0. Vacío = false. */
export function parseBoolean(input: string | number | boolean | null | undefined): ParseResult<boolean> {
  if (input === null || input === undefined) return ok(false);
  if (typeof input === 'boolean') return ok(input);
  const text = normalizeText(String(input));
  if (text === '') return ok(false);
  if (['si', 's', 'true', '1', 'yes', 'y'].includes(text)) return ok(true);
  if (['no', 'n', 'false', '0'].includes(text)) return ok(false);
  return fail(`"${input}" debe ser "si" o "no".`);
}

/** Código de barras: solo dígitos, EAN-8/UPC-A/EAN-13/GTIN-14. Vacío = null. */
export function parseBarcode(input: string | number | null | undefined): ParseResult<string | null> {
  if (input === null || input === undefined) return ok(null);
  const text = (typeof input === 'number' ? String(input) : input).trim().replace(/[\s-]/g, '');
  if (text === '') return ok(null);
  if (!/^\d+$/.test(text) || ![8, 12, 13, 14].includes(text.length)) {
    return fail('El código de barras debe tener 8, 12, 13 o 14 dígitos.');
  }
  return ok(text);
}

/** Neutraliza inyección de fórmulas al exportar celdas a CSV/Excel. */
export function neutralizeSpreadsheetFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
