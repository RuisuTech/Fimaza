import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

function loadLocalEnv() {
  const file = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator === -1) continue;
    const key = line.slice(0, separator);
    const value = line.slice(separator + 1);
    if (!process.env[key]) process.env[key] = value;
  }
}

loadLocalEnv();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const adminEmail = process.env.E2E_ADMIN_EMAIL;
const adminPassword = process.env.E2E_ADMIN_PASSWORD;

const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);
const hasAdminConfig = Boolean(adminEmail && adminPassword);
const hasDatabaseConfig = hasSupabaseConfig && hasAdminConfig;

function createAdminClient(): SupabaseClient {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signInAdmin(admin: SupabaseClient) {
  const { error } = await admin.auth.signInWithPassword({
    email: adminEmail!,
    password: adminPassword!,
  });
  expect(error).toBeNull();
}

async function login(page: Page) {
  await page.goto('/login');
  await page.getByPlaceholder('vendedora01').fill(adminEmail!);
  await page.getByPlaceholder('••••••••').fill(adminPassword!);
  await page.getByText('Ingresar', { exact: true }).click();
}

const today = () => new Date().toISOString().slice(0, 10);
const daysFromNow = (days: number) =>
  new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

test('sprint 3 dashboards, reports and backups screens render without visible errors', async ({
  page,
}) => {
  test.skip(!hasAdminConfig, 'Admin E2E credentials are not configured');

  await login(page);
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

  const errorPattern =
    /No se pudieron cargar|Error inesperado|Ocurrió un error inesperado|No autorizado/i;

  for (const [route, title] of routes) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(page.getByText(errorPattern).first()).toHaveCount(0);
  }
});

test('purchase invoice persists header and detail totals', async () => {
  test.skip(!hasDatabaseConfig, 'Supabase or admin E2E credentials are not configured');

  const admin = createAdminClient();
  const suffix = Date.now();
  const serie = `E3${String(suffix).slice(-6)}`;
  const numero = String(suffix);
  let invoiceId: number | undefined;

  try {
    await signInAdmin(admin);

    const providers = await admin
      .from('proveedores')
      .select('id')
      .eq('estado', true)
      .order('id', { ascending: true })
      .limit(50);
    expect(providers.error).toBeNull();

    if (!providers.data || providers.data.length === 0) {
      test.skip(true, 'No active provider is available for the invoice');
      return;
    }

    const providerIds = providers.data.map((provider) => Number(provider.id));

    const order = await admin
      .from('ordenes_compra')
      .select('id, id_proveedor')
      .in('id_proveedor', providerIds)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    expect(order.error).toBeNull();

    if (!order.data) {
      test.skip(true, 'No purchase order is available to attach an invoice');
      return;
    }

    const variant = await admin
      .from('producto_variantes')
      .select('id')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();
    expect(variant.error).toBeNull();

    if (!variant.data) {
      test.skip(true, 'No product variant is available for the invoice');
      return;
    }

    const variantId = Number(variant.data.id);

    const invoice = await admin.rpc('create_purchase_invoice', {
      p_serie: serie,
      p_numero: numero,
      p_order_id: Number(order.data.id),
      p_provider_id: Number(order.data.id_proveedor),
      p_emission: today(),
      p_due_date: daysFromNow(30),
      p_status: 'Pendiente',
      p_lines: [{ variant_id: variantId, cantidad: 2, precio_unitario: 50 }],
    });
    expect(invoice.error).toBeNull();
    invoiceId = Number(invoice.data.id);

    expect(invoice.data.serie).toBe(serie);
    expect(invoice.data.numero).toBe(numero);
    expect(Number(invoice.data.base_imponible)).toBe(100);
    expect(Number(invoice.data.igv)).toBe(18);
    expect(Number(invoice.data.monto)).toBe(118);

    const persisted = await admin
      .from('facturas_compra')
      .select('id, serie, numero, id_proveedor, base_imponible, igv, monto, estado')
      .eq('id', invoiceId)
      .maybeSingle();
    expect(persisted.error).toBeNull();
    expect(persisted.data?.serie).toBe(serie);
    expect(persisted.data?.numero).toBe(numero);
    expect(Number(persisted.data?.id_proveedor)).toBe(Number(order.data.id_proveedor));
    expect(Number(persisted.data?.base_imponible)).toBe(100);
    expect(Number(persisted.data?.igv)).toBe(18);
    expect(Number(persisted.data?.monto)).toBe(118);
    expect(persisted.data?.estado).toBe('Pendiente');

    const details = await admin
      .from('factura_compra_detalles')
      .select('id_factura, id_variante, cantidad, precio_unitario, subtotal')
      .eq('id_factura', invoiceId);
    expect(details.error).toBeNull();
    expect(details.data).toHaveLength(1);
    expect(Number(details.data?.[0].id_variante)).toBe(variantId);
    expect(Number(details.data?.[0].cantidad)).toBe(2);
    expect(Number(details.data?.[0].precio_unitario)).toBe(50);
    expect(Number(details.data?.[0].subtotal)).toBe(100);
  } finally {
    if (invoiceId) {
      await admin.from('factura_compra_detalles').delete().eq('id_factura', invoiceId);
      await admin.from('facturas_compra').delete().eq('id', invoiceId);
    }
    await admin.auth.signOut();
  }
});

test('inventory adjustment persists stock and movement, then restores the original stock', async () => {
  test.skip(!hasDatabaseConfig, 'Supabase or admin E2E credentials are not configured');

  const admin = createAdminClient();
  const suffix = Date.now();
  const motivo = `Ajuste E2E ${suffix}`;
  const restoreMotivo = `Restauración E2E ${suffix}`;
  let original: {
    variantId: number;
    stockActual: number;
    stockMinimo: number;
    stockMaximo: number;
  } | null = null;
  let adjusted = false;

  try {
    await signInAdmin(admin);

    const inventory = await admin
      .from('inventario')
      .select('id_variante, stock_actual, stock_minimo, stock_maximo')
      .order('id', { ascending: true })
      .limit(1)
      .maybeSingle();
    expect(inventory.error).toBeNull();

    if (!inventory.data) {
      test.skip(true, 'No inventory row is available to adjust');
      return;
    }

    const variantId = Number(inventory.data.id_variante);
    const targetStock = Number(inventory.data.stock_actual) + 5;
    const targetMax = Math.max(Number(inventory.data.stock_maximo), targetStock);

    original = {
      variantId,
      stockActual: Number(inventory.data.stock_actual),
      stockMinimo: Number(inventory.data.stock_minimo),
      stockMaximo: Number(inventory.data.stock_maximo),
    };

    const adjustment = await admin.rpc('adjust_inventory_with_reason', {
      p_variant_id: variantId,
      p_stock_actual: targetStock,
      p_stock_minimo: original.stockMinimo,
      p_stock_maximo: targetMax,
      p_motivo: motivo,
    });
    expect(adjustment.error).toBeNull();
    adjusted = true;
    expect(Number(adjustment.data.id_variante)).toBe(variantId);
    expect(Number(adjustment.data.stock_actual)).toBe(targetStock);
    expect(adjustment.data.motivo).toBe(motivo);

    const persistedInventory = await admin
      .from('inventario')
      .select('stock_actual, stock_minimo, stock_maximo')
      .eq('id_variante', variantId)
      .maybeSingle();
    expect(persistedInventory.error).toBeNull();
    expect(Number(persistedInventory.data?.stock_actual)).toBe(targetStock);
    expect(Number(persistedInventory.data?.stock_maximo)).toBe(targetMax);

    const movement = await admin
      .from('movimientos_inventario')
      .select('id, id_variante, tipo, cantidad, motivo')
      .eq('id_variante', variantId)
      .eq('motivo', motivo)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    expect(movement.error).toBeNull();
    expect(movement.data).not.toBeNull();
    expect(movement.data?.tipo).toBe('ajuste');
    expect(Number(movement.data?.cantidad)).toBe(5);
    expect(movement.data?.motivo).toBe(motivo);
  } finally {
    if (original && adjusted) {
      await admin.rpc('adjust_inventory_with_reason', {
        p_variant_id: original.variantId,
        p_stock_actual: original.stockActual,
        p_stock_minimo: original.stockMinimo,
        p_stock_maximo: original.stockMaximo,
        p_motivo: restoreMotivo,
      });
      await admin
        .from('movimientos_inventario')
        .delete()
        .ilike('motivo', `%${suffix}%`);
    }
    await admin.auth.signOut();
  }
});

test('logical backup is created, listed, validated and deleted', async () => {
  test.setTimeout(120_000);
  test.skip(!hasDatabaseConfig, 'Supabase or admin E2E credentials are not configured');

  const admin = createAdminClient();
  let backupId: number | undefined;

  try {
    await signInAdmin(admin);

    const created = await admin.rpc('create_logical_backup', { p_tipo: 'Manual' });
    expect(created.error).toBeNull();
    backupId = Number(created.data.id);
    expect(created.data.id).toBeTruthy();
    expect(created.data.codigo).toMatch(/^BK-/);
    expect(created.data.estado).toBe('Válido');

    const persisted = await admin
      .from('backups')
      .select('id, codigo, nombre_archivo, tamano_bytes, estado, tipo, checksum, payload')
      .eq('id', backupId)
      .maybeSingle();
    expect(persisted.error).toBeNull();
    expect(persisted.data?.codigo).toBe(created.data.codigo);
    expect(persisted.data?.estado).toBe('Válido');
    expect(persisted.data?.tipo).toBe('Manual');
    expect(persisted.data?.nombre_archivo).toMatch(/^fimaza-backup-/);
    expect(Number(persisted.data?.tamano_bytes)).toBeGreaterThan(0);
    expect(persisted.data?.checksum).toBe(created.data.checksum);

    const validation = await admin.rpc('validate_logical_backup', {
      p_payload: persisted.data!.payload,
    });
    expect(validation.error).toBeNull();
    expect(validation.data.valid).toBe(true);
    expect(Number(validation.data.version)).toBe(1);
  } finally {
    if (backupId) {
      const deleted = await admin.rpc('delete_logical_backup', {
        p_backup_id: backupId,
      });
      expect(deleted.error).toBeNull();
    }
    await admin.auth.signOut();
  }
});

test('invalid backup payload is reported as invalid', async () => {
  test.skip(!hasDatabaseConfig, 'Supabase or admin E2E credentials are not configured');

  const admin = createAdminClient();

  try {
    await signInAdmin(admin);

    const invalid = await admin.rpc('validate_logical_backup', {
      p_payload: { version: 1, tables: { clientes: 'not-an-array' } },
    });
    expect(invalid.error).toBeNull();
    expect(invalid.data.valid).toBe(false);
    expect(invalid.data.error).toBeTruthy();

    const notAnObject = await admin.rpc('validate_logical_backup', {
      p_payload: 'texto inválido',
    });
    expect(notAnObject.error).toBeNull();
    expect(notAnObject.data.valid).toBe(false);
  } finally {
    await admin.auth.signOut();
  }
});
