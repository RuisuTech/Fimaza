import type { ModuleTab } from '@/components/admin/ModuleTabs';
import { canAccessReport, type ReportKey } from '@/lib/modules';

interface GestionPermissions {
  isAdmin: boolean;
  modules: string[];
}

export function gestionTabs(
  active: 'usuarios' | 'clientes' | 'productos' | 'proveedores',
  permissions?: GestionPermissions,
): ModuleTab[] {
  const tabs: ModuleTab[] = [
    { label: 'Usuarios', route: '/(admin)/usuarios', active: active === 'usuarios', icon: 'people-outline' },
    { label: 'Clientes', route: '/(admin)/clientes', active: active === 'clientes', icon: 'person-outline' },
    { label: 'Productos', route: '/(admin)/productos', active: active === 'productos', icon: 'pricetags-outline' },
    { label: 'Proveedores', route: '/(admin)/proveedores', active: active === 'proveedores', icon: 'business-outline' },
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

export function ventasTabs(
  active: 'dashboard' | 'carrito' | 'guia-salida',
): ModuleTab[] {
  return [
    {
      label: 'Dashboard',
      route: '/(admin)/ventas/dashboard',
      active: active === 'dashboard',
      icon: 'stats-chart-outline',
    },
    {
      label: 'Carrito',
      route: '/(admin)/ventas/carrito',
      active: active === 'carrito',
      icon: 'cart-outline',
    },
    {
      label: 'Guías de venta',
      route: '/(admin)/ventas/guia-salida',
      active: active === 'guia-salida',
      icon: 'exit-outline',
    },
  ];
}

export function comprasTabs(
  active: 'dashboard' | 'pedidos' | 'cotizaciones' | 'orden' | 'facturas',
  permissions?: { isAdmin: boolean },
): ModuleTab[] {
  const tabs: ModuleTab[] = [
    {
      label: 'Dashboard',
      route: '/(admin)/compras/dashboard',
      active: active === 'dashboard',
      icon: 'stats-chart-outline',
    },
    { label: 'Pedidos', route: '/(admin)/compras/pedidos', active: active === 'pedidos', icon: 'clipboard-outline' },
    {
      label: 'Cotizaciones',
      route: '/(admin)/compras/cotizaciones',
      active: active === 'cotizaciones',
      icon: 'document-outline',
    },
    {
      label: 'Orden de compra',
      route: '/(admin)/compras/orden',
      active: active === 'orden',
      icon: 'bag-check-outline',
    },
    {
      label: 'Facturas',
      route: '/(admin)/compras/facturas',
      active: active === 'facturas',
      icon: 'receipt-outline',
    },
  ];

  if (permissions && !permissions.isAdmin) {
    return tabs.filter(tab => tab.label !== 'Dashboard');
  }
  return tabs;
}

export function almacenTabs(
  active: 'dashboard' | 'guia-salida' | 'guia-entrada' | 'inventario' | 'faltantes',
): ModuleTab[] {
  return [
    {
      label: 'Dashboard',
      route: '/(admin)/almacen/dashboard',
      active: active === 'dashboard',
      icon: 'stats-chart-outline',
    },
    {
      label: 'Guía de traslado',
      route: '/(admin)/almacen/guia-salida',
      active: active === 'guia-salida',
      icon: 'exit-outline',
    },
    {
      label: 'Guía de entrada',
      route: '/(admin)/almacen/guia-entrada',
      active: active === 'guia-entrada',
      icon: 'enter-outline',
    },
    {
      label: 'Inventario',
      route: '/(admin)/almacen/inventario',
      active: active === 'inventario',
      icon: 'cube-outline',
    },
    {
      label: 'Faltantes',
      route: '/(admin)/almacen/faltantes',
      active: active === 'faltantes',
      icon: 'alert-circle-outline',
    },
  ];
}

export interface ReportPermissions {
  isAdmin: boolean;
  modules: string[];
}

const REPORT_TABS: { key: ReportKey; label: string; route: string; icon: ModuleTab['icon'] }[] = [
  { key: 'ventas', label: 'Ventas', route: '/(admin)/reportes/ventas', icon: 'cart-outline' },
  { key: 'almacen', label: 'Almacén', route: '/(admin)/reportes/almacen', icon: 'cube-outline' },
  { key: 'compras', label: 'Compras', route: '/(admin)/reportes/compras', icon: 'bag-outline' },
];

export function reportesTabs(
  active: ReportKey,
  permissions?: ReportPermissions,
): ModuleTab[] {
  const visible = permissions
    ? REPORT_TABS.filter(tab =>
        canAccessReport(tab.key, permissions.isAdmin ? 'admin' : 'vendedor', permissions.modules),
      )
    : REPORT_TABS;

  return visible.map(tab => ({
    label: tab.label,
    route: tab.route,
    active: tab.key === active,
    icon: tab.icon,
  }));
}
