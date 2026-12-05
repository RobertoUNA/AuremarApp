const MAX_SKU_LENGTH = 32;

function normalizeForSku(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Genera un SKU legible a partir del nombre del producto y, si tiene código de barras,
 * agrega sus últimos 4 dígitos para distinguir productos con el mismo nombre.
 * Evita colisiones contra `taken` (en mayúsculas) y agrega el SKU generado al set.
 */
export function generateProductSku(
  name: string,
  taken: Set<string>,
  barcode?: string | null,
): string {
  const base = normalizeForSku(name).slice(0, 24).replace(/-+$/g, '') || 'PROD';
  const code = (barcode ?? '').replace(/\D/g, '').slice(-4);
  const withCode = code ? `${base}-${code}` : base;
  const root = withCode.slice(0, MAX_SKU_LENGTH);
  let candidate = root.length >= 2 ? root : `${root}0`;
  let counter = 2;

  while (taken.has(candidate)) {
    const suffix = `-${counter}`;
    candidate = `${withCode.slice(0, MAX_SKU_LENGTH - suffix.length)}${suffix}`;
    counter += 1;
  }

  taken.add(candidate);
  return candidate;
}
