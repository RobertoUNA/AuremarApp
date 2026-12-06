import path from 'node:path';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';

const testEmail = `e2e-import-${Date.now()}@example.test`;
const testPassword = 'E2ePassword!2026';

const facturaUno = path.join(process.cwd(), 'invoices', 'Factura_1.xlsx');
const facturasJuntas = path.join(process.cwd(), 'invoices', 'Facturas Juntas.xlsx');

test.describe('Importación de facturas reales', () => {
  test.afterAll(async () => {
    const dbUrl =
      process.env.DATABASE_URL ??
      'postgresql://auremar:auremar_dev_local@localhost:5433/auremar_dev';
    const sql = postgres(dbUrl);
    try {
      await sql.unsafe(
        'DELETE FROM import_batches WHERE created_by_user_id = (SELECT id FROM "user" WHERE email = $1)',
        [testEmail],
      );
      await sql.unsafe('DELETE FROM "user" WHERE email = $1', [testEmail]);
    } finally {
      await sql.end();
    }
  });

  test('Lee una factura individual, permite editar su cabecera y luego lee el libro con 4 facturas', async ({
    page,
  }) => {
    const signUpResponse = await page.request.post('/api/auth/sign-up/email', {
      data: { name: 'E2E Imports', email: testEmail, password: testPassword },
    });
    expect(signUpResponse.ok()).toBe(true);

    await page.goto('/admin/importaciones', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Importaciones', level: 1 })).toBeVisible();

    // 1. Factura individual con layout humano (título + metadatos + tabla).
    await page.getByLabel('Archivo de facturas').setInputFiles(facturaUno);
    await page.getByRole('button', { name: 'Cargar y revisar' }).click();

    await expect(page).toHaveURL(/\/admin\/importaciones\?batch=/);
    await expect(page.getByRole('heading', { name: 'Lote · Factura_1.xlsx' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Factura 1' })).toBeVisible();
    await expect(page.getByText('Vaseline .25', { exact: true }).first()).toBeVisible();

    // 2. Editar cabecera: número único (para no chocar si Factura 1 ya existe en local), proveedor y fecha.
    const uniqueInvoice = `E2E-FAC-${Date.now()}`;
    await page.getByRole('button', { name: 'Editar cabecera' }).first().click();
    const headerForm = page
      .locator('form')
      .filter({ has: page.getByRole('button', { name: 'Guardar cabecera' }) });
    await headerForm.locator('input[name="invoiceNumber"]').fill(uniqueInvoice);
    await headerForm.locator('input[name="supplierName"]').fill('Proveedor E2E');
    await headerForm.locator('input[name="invoiceDate"]').fill('2026-11-27');
    await headerForm.getByRole('button', { name: 'Guardar cabecera' }).click();

    await expect(page.getByRole('heading', { level: 3, name: uniqueInvoice })).toBeVisible();
    await expect(page.getByText('Proveedor E2E')).toBeVisible();
    await page.getByRole('button', { name: 'Editar cabecera' }).first().click();
    const reopened = page
      .locator('form')
      .filter({ has: page.getByRole('button', { name: 'Guardar cabecera' }) });
    await expect(reopened.locator('input[name="invoiceDate"]')).toHaveValue('2026-11-27');
    await reopened.getByRole('button', { name: 'Cancelar' }).click();

    // 2b. Completar borrador de producto nuevo con marca del catálogo y presentación en oz, guardar (pliega + feedback) y revertir línea.
    const firstLine = page
      .locator('article article')
      .filter({ hasText: 'Vaseline .25' })
      .first();
    const openDraftBtn = firstLine.getByRole('button', { name: '+ Crear producto nuevo' });
    if (await openDraftBtn.isVisible()) {
      await openDraftBtn.click();
    }
    await firstLine.getByRole('button', { name: 'Línea del producto nuevo' }).click();
    await page.getByRole('option').nth(1).click();
    await firstLine.getByRole('button', { name: 'Marca (opcional)' }).click();
    await page.getByRole('option', { name: 'Fruit Fusion' }).click();
    await firstLine.getByRole('button', { name: 'Unidad de presentación' }).click();
    await page.getByRole('option', { name: 'Onzas (oz)' }).click();
    await firstLine.getByLabel('Contenido en oz').fill('8');
    await expect(firstLine.getByText(/236\.59 ml/).first()).toBeVisible();
    await firstLine.getByRole('button', { name: 'Guardar producto nuevo' }).click();

    await expect(firstLine.getByText('Producto nuevo guardado en la factura.')).toBeVisible();
    await expect(firstLine.getByRole('button', { name: 'Editar' })).toBeVisible();

    await firstLine.getByRole('button', { name: /Revertir línea/ }).click();
    await expect(
      firstLine.getByText('Línea revertida a los datos originales del archivo.'),
    ).toBeVisible();

    // 3. Libro con 4 hojas de factura (la hoja Resumen se ignora).
    await page.getByLabel('Archivo de facturas').setInputFiles(facturasJuntas);
    await page.getByRole('button', { name: 'Cargar y revisar' }).click();

    await expect(page).toHaveURL(/\/admin\/importaciones\?batch=/);
    await expect(
      page.getByRole('heading', { name: 'Lote · Facturas Juntas.xlsx' }),
    ).toBeVisible();
    await expect(page.getByText('4 factura(s)')).toBeVisible();
    for (const number of [1, 2, 3, 4]) {
      await expect(
        page.getByRole('heading', { level: 3, name: `Factura ${number}` }),
      ).toBeVisible();
    }
  });
});
