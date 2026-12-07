import { test, expect, type Page } from '@playwright/test';

const adminEmail = process.env.E2E_ADMIN_EMAIL;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;
const collaboratorEmail = process.env.E2E_COLLAB_EMAIL;
const collaboratorPassword = process.env.E2E_COLLAB_PASSWORD;
const inactiveEmail = process.env.E2E_INACTIVE_EMAIL;
const inactivePassword = process.env.E2E_INACTIVE_PASSWORD;

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('vendedora01').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByText('Ingresar', { exact: true }).click();
}

test('invalid credentials show a clear message', async ({ page }) => {
  await login(page, `usuario-invalido-${Date.now()}`, 'Clave#Incorrecta1');
  await expect(page.getByText(/incorrectos/i).first()).toBeVisible();
});

test('login is blocked after three failed attempts', async ({ page }) => {
  test.setTimeout(120_000);
  const identifier = `bloqueo-e2e-${Date.now()}`;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await login(page, identifier, 'Clave#Incorrecta1');
    if (attempt < 3) {
      await expect(page.getByText(/incorrectos/i).first()).toBeVisible();
    }
  }

  await expect(page.getByText(/bloqueado temporalmente/i).first()).toBeVisible();
});

test('inactive user cannot start a session', async ({ page }) => {
  test.skip(
    !inactiveEmail || !inactivePassword,
    'Inactive E2E credentials are not configured',
  );

  await login(page, inactiveEmail!, inactivePassword!);
  await expect(page.getByText(/inactivo/i).first()).toBeVisible();
});

test('login page and recovery link are available', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('Iniciar sesión', { exact: true })).toBeVisible();
  await page.getByText('¿Olvidaste tu contraseña?', { exact: true }).click();
  await expect(page.getByText('Recuperar contraseña', { exact: true })).toBeVisible();
});

test('admin can log in, open users and see role options', async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, 'Admin E2E credentials are not configured');

  await login(page, adminEmail!, adminPassword!);
  await expect(page.getByText('Panel principal', { exact: true })).toBeVisible();
  await page.goto('/usuarios');
  await expect(page.getByText('Registro de usuarios', { exact: true })).toBeVisible();
  await expect(page.getByText('Contraseña inicial', { exact: true })).toBeVisible();
  await expect(page.getByText('Administrador', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Vendedor', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Almacenero', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('HOJA · USUARIOS REGISTRADOS', { exact: true })).toBeVisible();
});

test('admin can open all operational modules', async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, 'Admin E2E credentials are not configured');

  await login(page, adminEmail!, adminPassword!);
  await expect(page.getByText('Panel principal', { exact: true })).toBeVisible();

  const modules = [
    ['/clientes', 'Registro de clientes'],
    ['/productos', 'Registro de productos'],
    ['/proveedores', 'Registro de proveedores'],
    ['/ventas/carrito', 'Carrito de ventas'],
    ['/almacen/inventario', 'Inventario'],
    ['/compras/pedidos', 'Pedidos de compra'],
  ] as const;

  for (const [route, title] of modules) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
});

test('admin can export the sales report as Excel', async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, 'Admin E2E credentials are not configured');

  await login(page, adminEmail!, adminPassword!);
  await expect(page.getByText('Panel principal', { exact: true })).toBeVisible();
  await page.goto('/reportes/ventas');
  await expect(page.getByText('Reporte de Ventas', { exact: true })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByText('Exportar Excel', { exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^reporte-ventas-.*\.xls$/);
});

test('admin can open the sprint 3 dashboards and reports', async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, 'Admin E2E credentials are not configured');

  await login(page, adminEmail!, adminPassword!);
  await expect(page.getByText('Panel principal', { exact: true })).toBeVisible();

  const routes = [
    ['/dashboards', 'Dashboards'],
    ['/ventas/dashboard', 'Dashboard de Ventas'],
    ['/almacen/dashboard', 'Dashboard de Almacén'],
    ['/compras/dashboard', 'Dashboard de Compras'],
    ['/reportes/ventas', 'Reporte de Ventas'],
    ['/reportes/almacen', 'Reporte de Almacén'],
    ['/reportes/compras', 'Reporte de Compras'],
    ['/respaldos', 'Respaldos de la Base de Datos'],
  ] as const;

  for (const [route, title] of routes) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
});

test('collaborator sees the role screen and cannot access users', async ({ page }) => {
  test.skip(
    !collaboratorEmail || !collaboratorPassword,
    'Collaborator E2E credentials are not configured',
  );

  await login(page, collaboratorEmail!, collaboratorPassword!);
  await expect(page.getByText(/Módulos de (ventas|almacén)/, { exact: false })).toBeVisible();
  await page.goto('/usuarios');
  await expect(page.getByText(/Módulos de (ventas|almacén)/, { exact: false })).toBeVisible();
});

test('admin can log out', async ({ page }) => {
  test.skip(!adminEmail || !adminPassword, 'Admin E2E credentials are not configured');

  await login(page, adminEmail!, adminPassword!);
  await expect(page.getByText('Panel principal', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).first().click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).last().click();
  await expect(page.getByText('Iniciar sesión', { exact: true })).toBeVisible();
});
