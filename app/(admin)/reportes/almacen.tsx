import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import AccessRestricted from '@/components/admin/AccessRestricted';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import StatusBadge from '@/components/admin/StatusBadge';
import AlertModal from '@/components/AlertModal';
import { reportesTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize } from '@/constants/theme';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { useUsers } from '@/context/UsersContext';
import { useWarehouse } from '@/context/WarehouseContext';
import { supabase } from '@/lib/supabase';
import { formatDateTime, monthRange, validateRange } from '@/lib/dates';
import { buildReportHtml, exportExcel, exportPdf } from '@/lib/export';

interface MovementRow {
  codigo: string;
  fecha: string;
  tipo: string;
  codigoProducto: string;
  producto: string;
  modelo: string;
  talla: string;
  cantidad: number;
  responsable: string;
}

interface StockRow {
  codigo: string;
  producto: string;
  modelo: string;
  talla: string;
  stock: number;
  minimo: number;
  estado: string;
}

interface QueryFilters {
  from: string;
  to: string;
  productId: string;
  categoryId: string;
  model: string;
  sizeId: string;
  movementType: string;
}

const initialRange = monthRange();
const initialQuery: QueryFilters = {
  from: initialRange.from,
  to: initialRange.to,
  productId: '',
  categoryId: '',
  model: '',
  sizeId: '',
  movementType: 'Todos',
};

const MOVEMENT_LABELS: Record<string, string> = {
  entrada: 'Entrada',
  salida: 'Salida',
  ajuste: 'Ajuste',
};

export default function ReporteAlmacenScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { movements, isLoading } = useWarehouse();
  const { products, variants, inventory } = useProducts();
  const { categorias, tallas, marcas } = useCatalogs();
  const { employees } = useUsers();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [productId, setProductId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [model, setModel] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [movementType, setMovementType] = useState('Todos');
  const [query, setQuery] = useState<QueryFilters>(initialQuery);
  const [employeeDirectory, setEmployeeDirectory] = useState<Record<number, string>>({});

  useEffect(() => {
    let active = true;
    void supabase.rpc('get_employee_directory').then(({ data }) => {
      if (!active || !Array.isArray(data)) return;
      const next: Record<number, string> = {};
      for (const row of data as { id: number; nombres: string; apellidos: string }[]) {
        next[Number(row.id)] = `${row.nombres} ${row.apellidos}`.trim();
      }
      setEmployeeDirectory(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const productOptions = useMemo(
    () => [
      { label: 'Todos los productos', value: '' },
      ...products.map(item => ({ label: item.nombre, value: String(item.id) })),
    ],
    [products],
  );
  const categoryOptions = useMemo(
    () => [
      { label: 'Todas las categorías', value: '' },
      ...categorias.map(item => ({ label: item.nombre_categoria, value: String(item.id) })),
    ],
    [categorias],
  );
  const sizeOptions = useMemo(
    () => [
      { label: 'Todas las tallas', value: '' },
      ...tallas.map(item => ({ label: item.numero_talla, value: String(item.id) })),
    ],
    [tallas],
  );

  const report = useMemo(() => {
    const range = validateRange(query.from, query.to);
    if (!range.valid || !range.start || !range.end) {
      return {
        valid: false,
        error: range.error,
        rows: [] as MovementRow[],
        stockRows: [] as StockRow[],
      };
    }

    const start = range.start;
    const end = range.end;
    const matchesProduct = (variantId: number) => {
      const variant = variants.find(item => item.id === variantId);
      const product = products.find(item => item.id === variant?.id_producto);
      if (!variant || !product) return null;
      if (query.productId && String(product.id) !== query.productId) return null;
      if (query.categoryId && String(product.id_categoria) !== query.categoryId) return null;
      if (query.sizeId && String(variant.id_talla) !== query.sizeId) return null;
      if (query.model && !product.nombre.toLowerCase().includes(query.model.trim().toLowerCase())) {
        return null;
      }
      return { variant, product };
    };

    const rows: MovementRow[] = [];
    for (const movement of movements) {
      const date = new Date(movement.fecha);
      if (date < start || date > end) continue;
      if (query.movementType !== 'Todos' && movement.tipo !== query.movementType) continue;
      const match = matchesProduct(movement.id_variante);
      if (!match) continue;
      const employee = employees.find(item => item.id === movement.id_empleado);
      const brand = marcas.find(item => item.id === match.product.id_marca)?.nombre_marca;
      rows.push({
        codigo: `MOV-${movement.id}`,
        fecha: formatDateTime(date),
        tipo: MOVEMENT_LABELS[movement.tipo] ?? movement.tipo,
        codigoProducto: match.variant.codigo_barras ?? `VAR-${match.variant.id}`,
        producto: match.product.nombre,
        modelo: brand ? `${brand} · ${match.product.nombre}` : match.product.nombre,
        talla: tallas.find(item => item.id === match.variant.id_talla)?.numero_talla ?? '—',
        cantidad: movement.cantidad,
        responsable:
          employeeDirectory[movement.id_empleado ?? 0] ??
          (employee ? `${employee.nombres} ${employee.apellidos}` : 'Sistema'),
      });
    }
    rows.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

    const stockRows: StockRow[] = [];
    for (const item of inventory) {
      const match = matchesProduct(item.id_variante);
      if (!match) continue;
      const brand = marcas.find(category => category.id === match.product.id_marca)?.nombre_marca;
      stockRows.push({
        codigo: match.variant.codigo_barras ?? `VAR-${match.variant.id}`,
        producto: match.product.nombre,
        modelo: brand ? `${brand} · ${match.product.nombre}` : match.product.nombre,
        talla: tallas.find(talla => talla.id === match.variant.id_talla)?.numero_talla ?? '—',
        stock: item.stock_actual,
        minimo: item.stock_minimo,
        estado: item.stock_actual <= item.stock_minimo ? 'Stock bajo' : 'Normal',
      });
    }
    stockRows.sort((a, b) => a.stock - b.stock);

    return { valid: true, error: undefined, rows, stockRows };
  }, [
    query,
    movements,
    inventory,
    variants,
    products,
    tallas,
    marcas,
    employees,
    employeeDirectory,
  ]);

  if (!isAdmin && !user?.modules?.includes('Almacen')) {
    return (
      <AdminPage
        active="Reportes"
        title="Reporte de Almacén"
        subtitle="Movimientos de entrada, salida y stock disponible."
        tabs={reportesTabs('almacen', { isAdmin, modules: user?.modules ?? [] })}
      >
        <AccessRestricted
          message="El Reporte de Almacén está disponible para administradores y usuarios con el módulo Almacén."
          onBack={() => router.replace('/(admin)/almacen/inventario' as any)}
        />
      </AdminPage>
    );
  }

  const movementColumns: DataTableColumn<MovementRow>[] = [
    {
      key: 'codigo',
      label: 'Código movimiento',
      flex: 1.2,
      render: row => <Text style={S.textBold}>{row.codigo}</Text>,
    },
    {
      key: 'fecha',
      label: 'Fecha',
      flex: 1.2,
      render: row => <Text style={S.text}>{row.fecha}</Text>,
    },
    {
      key: 'tipo',
      label: 'Tipo',
      flex: 0.8,
      align: 'center',
      render: row => (
        <StatusBadge
          label={row.tipo}
          tone={row.tipo === 'Entrada' ? 'success' : row.tipo === 'Salida' ? 'danger' : 'warning'}
          align="center"
        />
      ),
    },
    {
      key: 'codigoProducto',
      label: 'Código producto',
      flex: 1.1,
      render: row => <Text style={S.text}>{row.codigoProducto}</Text>,
    },
    {
      key: 'producto',
      label: 'Nombre del producto',
      flex: 1.6,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'modelo',
      label: 'Modelo',
      flex: 1.6,
      render: row => <Text style={S.text}>{row.modelo}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.6,
      align: 'center',
      render: row => <Text style={S.text}>{row.talla}</Text>,
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      flex: 0.7,
      align: 'center',
      render: row => <Text style={S.textBold}>{row.cantidad}</Text>,
    },
    {
      key: 'responsable',
      label: 'Responsable',
      flex: 1.4,
      render: row => <Text style={S.text}>{row.responsable}</Text>,
    },
  ];

  const stockColumns: DataTableColumn<StockRow>[] = [
    {
      key: 'codigo',
      label: 'Código',
      flex: 1.2,
      render: row => <Text style={S.text}>{row.codigo}</Text>,
    },
    {
      key: 'producto',
      label: 'Producto',
      flex: 1.8,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'modelo',
      label: 'Modelo',
      flex: 1.6,
      render: row => <Text style={S.text}>{row.modelo}</Text>,
    },
    {
      key: 'talla',
      label: 'Talla',
      flex: 0.6,
      align: 'center',
      render: row => <Text style={S.text}>{row.talla}</Text>,
    },
    {
      key: 'stock',
      label: 'Stock actual',
      flex: 0.8,
      align: 'center',
      render: row => <Text style={S.textBold}>{row.stock}</Text>,
    },
    {
      key: 'minimo',
      label: 'Mínimo',
      flex: 0.7,
      align: 'center',
      render: row => <Text style={S.text}>{row.minimo}</Text>,
    },
    {
      key: 'estado',
      label: 'Estado',
      flex: 0.9,
      align: 'center',
      render: row => (
        <StatusBadge
          label={row.estado}
          tone={row.estado === 'Stock bajo' ? 'warning' : 'success'}
          align="center"
        />
      ),
    },
  ];

  const movementHeaders = [
    'Código movimiento',
    'Fecha',
    'Tipo',
    'Código producto',
    'Nombre del producto',
    'Modelo',
    'Talla',
    'Cantidad',
    'Responsable',
  ];

  const movementExportRows = report.rows.map(row => [
    row.codigo,
    row.fecha,
    row.tipo,
    row.codigoProducto,
    row.producto,
    row.modelo,
    row.talla,
    row.cantidad,
    row.responsable,
  ]);

  const runSearch = () => {
    const range = validateRange(from, to);
    if (!range.valid) {
      showAlert('warning', 'Filtros inválidos', range.error ?? 'Revisa las fechas.');
      return;
    }
    setQuery({ from, to, productId, categoryId, model, sizeId, movementType });
  };

  const clearFilters = () => {
    const range = monthRange();
    setFrom(range.from);
    setTo(range.to);
    setProductId('');
    setCategoryId('');
    setModel('');
    setSizeId('');
    setMovementType('Todos');
    setQuery(initialQuery);
  };

  const ensureRows = (): boolean => {
    if (!report.valid) {
      showAlert('warning', 'Filtros inválidos', report.error ?? 'Revisa las fechas.');
      return false;
    }
    if (report.rows.length === 0) {
      showAlert(
        'info',
        'Sin resultados',
        'No se encontraron movimientos de almacén para los filtros seleccionados.',
      );
      return false;
    }
    return true;
  };

  return (
    <AdminPage
      active="Reportes"
      title="Reporte de Almacén"
      subtitle={`Movimientos de entrada, salida y stock disponible · ${user?.name ?? 'Almacén'}.`}
      tabs={reportesTabs('almacen', { isAdmin, modules: user?.modules ?? [] })}
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del reporte">
          <View style={S.row}>
            <TextField label="Fecha inicial" value={from} onChangeText={setFrom} style={S.field} />
            <TextField label="Fecha final" value={to} onChangeText={setTo} style={S.field} />
            <SelectField
              label="Producto"
              value={productId}
              options={productOptions}
              onChange={setProductId}
              style={S.fieldWide}
            />
            <SelectField
              label="Categoría"
              value={categoryId}
              options={categoryOptions}
              onChange={setCategoryId}
              style={S.field}
            />
            <TextField
              label="Modelo"
              value={model}
              onChangeText={setModel}
              placeholder="Buscar modelo…"
              style={S.field}
            />
            <SelectField
              label="Talla"
              value={sizeId}
              options={sizeOptions}
              onChange={setSizeId}
              style={S.fieldSmall}
            />
            <SelectField
              label="Tipo de movimiento"
              value={movementType}
              options={[
                { label: 'Todos', value: 'Todos' },
                { label: 'Entrada', value: 'entrada' },
                { label: 'Salida', value: 'salida' },
                { label: 'Ajuste', value: 'ajuste' },
              ]}
              onChange={setMovementType}
              style={S.field}
            />
          </View>

          <View style={S.actionsRow}>
            <AdminButton label="Buscar" icon="search-outline" onPress={runSearch} />
            <AdminButton
              label="Limpiar"
              variant="secondary"
              icon="refresh-outline"
              onPress={clearFilters}
            />
            <AdminButton
              label="Exportar Excel"
              variant="secondary"
              icon="grid-outline"
              onPress={async () => {
                if (!ensureRows()) return;
                try {
                  await exportExcel(
                    `reporte-almacen-${new Date().toISOString().slice(0, 10)}`,
                    'Movimientos',
                    movementHeaders,
                    movementExportRows,
                  );
                  showAlert('success', 'Excel generado', 'El reporte fue exportado correctamente.');
                } catch (error) {
                  showAlert(
                    'error',
                    'No se pudo exportar',
                    error instanceof Error ? error.message : 'Error al generar Excel.',
                  );
                }
              }}
            />
            <AdminButton
              label="Generar PDF"
              variant="secondary"
              icon="document-text-outline"
              onPress={async () => {
                if (!ensureRows()) return;
                try {
                  const html = buildReportHtml({
                    title: 'Reporte de Almacén',
                    subtitle: `Periodo ${query.from} al ${query.to}`,
                    headers: movementHeaders,
                    rows: movementExportRows,
                    summary: [
                      { label: 'Movimientos', value: String(report.rows.length) },
                      { label: 'Existencias consultadas', value: String(report.stockRows.length) },
                    ],
                  });
                  await exportPdf(html);
                  showAlert('success', 'PDF generado', 'Se abrió el documento para imprimir o guardar.');
                } catch (error) {
                  showAlert(
                    'error',
                    'No se pudo generar el PDF',
                    error instanceof Error ? error.message : 'Error al generar PDF.',
                  );
                }
              }}
            />
            <AdminButton
              label="Retornar"
              variant="secondary"
              icon="arrow-back-outline"
              onPress={() => router.replace('/(admin)/almacen/inventario' as any)}
            />
          </View>
          <Text style={[styles.hint, !report.valid && styles.hintError]}>
            {report.valid
              ? 'Usa Buscar para aplicar los filtros. Las fechas aceptan el formato DD/MM/AAAA.'
              : report.error}
          </Text>
        </AdminCard>

        <AdminCard title="Hoja · Movimientos de almacén">
          <DataTable
            columns={movementColumns}
            rows={report.rows}
            loading={isLoading}
            keyExtractor={(row, index) => `${row.codigo}-${index}`}
            minWidth={1180}
            emptyText="No se encontraron resultados"
            emptyHint="Ajusta las fechas, el tipo de movimiento o los filtros de producto."
          />
        </AdminCard>

        <AdminCard title="Existencias disponibles con los filtros actuales">
          <DataTable
            columns={stockColumns}
            rows={report.stockRows}
            loading={isLoading}
            keyExtractor={(row, index) => `${row.codigo}-${index}`}
            minWidth={880}
            emptyText="No se encontraron existencias"
            emptyHint="Prueba con otro producto, categoría o talla."
          />
        </AdminCard>
      </View>

      <AlertModal
        visible={alert.visible}
        type={alert.type}
        title={alert.title}
        message={alert.message}
        onClose={closeAlert}
      />
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  hint: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 17,
    marginTop: 10,
  },
  hintError: {
    color: ADMIN.danger,
  },
});
