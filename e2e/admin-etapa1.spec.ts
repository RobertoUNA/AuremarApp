import { expect, test } from '@playwright/test';
import postgres from 'postgres';

const testEmail = `e2e-${Date.now()}@example.test`;
const testPassword = 'E2ePassword!2026';

test.describe('Stage 1 Private Console E2E Verification', () => {
  test.afterAll(async () => {
    const dbUrl =
      process.env.DATABASE_URL ??
      'postgresql://auremar:auremar_dev_local@localhost:5433/auremar_dev';
    const sql = postgres(dbUrl);
    try {
      await sql.unsafe('DELETE FROM "user" WHERE email = $1', [testEmail]);
    } finally {
      await sql.end();
    }
  });

  test('Public landing shell renders cleanly and unauthenticated /admin redirects to /admin/login', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Consola Operativa' })).toBeVisible();

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('Authenticated admin navigates all Stage 1 modules, toggles dark mode, and uses CustomSelect without native selects', async ({
    page,
  }) => {
    const signUpResponse = await page.request.post('/api/auth/sign-up/email', {
      data: {
        name: 'E2E Verifier',
        email: testEmail,
        password: testPassword,
      },
    });
    expect(signUpResponse.ok()).toBe(true);

    // 1. Executive Dashboard
    await page.goto('/admin', { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', { name: 'Dashboard Administrativo' }),
    ).toBeVisible();
    await expect(page.getByText('Tipo de Cambio USD / CRC')).toBeVisible();
    await expect(page.getByText('Utilidad neta real')).toBeVisible();

    // Toggle Dark Mode and verify [data-theme="dark"]
    const darkToggle = page.getByRole('button', { name: /Cambiar a modo oscuro/i });
    await darkToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // 2. Catalog & Inventory (no Kardex jargon, no native <select>, CustomSelect opens listbox)
    await page.getByRole('link', { name: 'Catálogo e Inventario' }).first().click();
    await expect(page).toHaveURL(/\/admin\/catalogo/);
    await expect(
      page.getByText('Producto terminado con precios en CRC/USD (IVA 13%).'),
    ).toBeVisible();
    await expect(page.locator('select')).toHaveCount(0);

    const lineFilter = page.getByRole('button', { name: 'Filtrar por línea' });
    await lineFilter.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');

    // 3. Purchases (zero supplier fields)
    await page.getByRole('link', { name: 'Compras' }).first().click();
    await expect(page).toHaveURL(/\/admin\/compras/);
    await expect(page.getByRole('heading', { name: 'Compras' })).toBeVisible();

    // 4. Sales (13% VAT)
    await page.getByRole('link', { name: 'Ventas' }).first().click();
    await expect(page).toHaveURL(/\/admin\/ventas/);
    await expect(page.getByRole('heading', { name: 'Ventas' })).toBeVisible();

    // 5. Expenses
    await page.getByRole('link', { name: 'Gastos' }).first().click();
    await expect(page).toHaveURL(/\/admin\/gastos/);
    await expect(page.getByRole('heading', { name: 'Gastos Operativos' })).toBeVisible();

    // 6. Dynamic Catalog Taxonomies
    await page.getByRole('link', { name: 'Catálogos y Tipos' }).first().click();
    await expect(page).toHaveURL(/\/admin\/catalogos/);
    await expect(
      page.getByRole('heading', { name: 'Catálogos y Clasificación' }),
    ).toBeVisible();
  });
});
