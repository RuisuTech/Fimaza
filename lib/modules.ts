export type ModuleKey = 'Ventas' | 'Compras' | 'Almacen';

export const MODULE_LABELS: Record<ModuleKey, string> = {
  Ventas: 'Ventas',
  Compras: 'Compras',
  Almacen: 'Almacén',
};

export const MODULE_ROUTES: Record<ModuleKey, string> = {
  Ventas: '/(admin)/ventas/carrito',
  Compras: '/(admin)/compras/pedidos',
  Almacen: '/(admin)/almacen/inventario',
};

export function hasAnyModule(
  modules: string[] | undefined,
  required: ModuleKey[],
): boolean {
  if (!modules) return false;
  return required.some(module => modules.includes(module));
}

export type AdminSectionAccess = 'admin' | 'any' | ModuleKey | null;

export function requiredAccessForSection(section?: string): AdminSectionAccess {
  switch (section) {
    case undefined:
    case 'index':
    case 'usuarios':
      return 'admin';
    case 'ventas':
    case 'reportes':
    case 'clientes':
      return 'Ventas';
    case 'compras':
    case 'proveedores':
      return 'Compras';
    case 'almacen':
      return 'Almacen';
    case 'productos':
      return 'any';
    default:
      return null;
  }
}

export function canAccessAdminSection(
  role: string | undefined,
  modules: string[] | undefined,
  section?: string,
): boolean {
  if (role === 'admin') return true;

  const access = requiredAccessForSection(section);
  if (access === 'admin' || access === null) return false;
  if (access === 'any') return hasAnyModule(modules, ['Ventas', 'Compras', 'Almacen']);

  return modules?.includes(access) ?? false;
}
