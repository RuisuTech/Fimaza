import type { ModuleTab } from '@/components/admin/ModuleTabs';

interface GestionPermissions {
  isAdmin: boolean;
  modules: string[];
}

export function gestionTabs(
  active: 'usuarios' | 'clientes' | 'productos' | 'proveedores',
  permissions?: GestionPermissions,
): ModuleTab[] {
  const tabs: ModuleTab[] = [
    { label: 'Usuarios', route: '/(admin)/usuarios', active: active === 'usuarios' },
    { label: 'Clientes', route: '/(admin)/clientes', active: active === 'clientes' },
    { label: 'Productos', route: '/(admin)/productos', active: active === 'productos' },
    { label: 'Proveedores', route: '/(admin)/proveedores', active: active === 'proveedores' },
  ];

  if (!permissions) return tabs;

  const { isAdmin, modules } = permissions;

  return tabs.filter(tab => {
    if (tab.label === 'Usuarios') return isAdmin;
    if (tab.label === 'Clientes') return isAdmin || modules.includes('Ventas');
    if (tab.label === 'Productos') {
      return isAdmin || modules.some(module => ['Ventas', 'Compras', 'Almacen'].includes(module));
    }
    if (tab.label === 'Proveedores') return isAdmin || modules.includes('Compras');
    return true;
  });
}

export function ventasTabs(active: 'carrito' | 'guia-salida'): ModuleTab[] {
  return [
    { label: 'Carrito', route: '/(admin)/ventas/carrito', active: active === 'carrito' },
    {
      label: 'Guías de salida',
      route: '/(admin)/ventas/guia-salida',
      active: active === 'guia-salida',
    },
  ];
}

export function comprasTabs(
  active: 'pedidos' | 'cotizaciones' | 'orden' | 'facturas',
): ModuleTab[] {
  return [
    { label: 'Pedidos', route: '/(admin)/compras/pedidos', active: active === 'pedidos' },
    {
      label: 'Cotizaciones',
      route: '/(admin)/compras/cotizaciones',
      active: active === 'cotizaciones',
    },
    { label: 'Orden de compra', route: '/(admin)/compras/orden', active: active === 'orden' },
    { label: 'Facturas', route: '/(admin)/compras/facturas', active: active === 'facturas' },
  ];
}

export function almacenTabs(
  active: 'guia-salida' | 'guia-entrada' | 'inventario' | 'faltantes',
): ModuleTab[] {
  return [
    {
      label: 'Guía de salida',
      route: '/(admin)/almacen/guia-salida',
      active: active === 'guia-salida',
    },
    {
      label: 'Guía de entrada',
      route: '/(admin)/almacen/guia-entrada',
      active: active === 'guia-entrada',
    },
    {
      label: 'Inventario',
      route: '/(admin)/almacen/inventario',
      active: active === 'inventario',
    },
    {
      label: 'Faltantes',
      route: '/(admin)/almacen/faltantes',
      active: active === 'faltantes',
    },
  ];
}
