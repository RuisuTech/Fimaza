import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import AccessRestricted from '@/components/admin/AccessRestricted';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import AlertModal from '@/components/AlertModal';
import BarChart from '@/components/charts/BarChart';
import { reportesTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useClients } from '@/context/ClientsContext';
import { useProducts } from '@/context/ProductsContext';
import { useSales } from '@/context/SalesContext';
import { clientDisplayName } from '@/lib/clients';
import {
  buildPeriodBuckets,
  findBucket,
  formatDateInput,
  monthRange,
  PERIOD_MODES,
  type PeriodMode,
  validateRange,
} from '@/lib/dates';
import { buildReportHtml, exportExcel, exportPdf } from '@/lib/export';

interface SaleReportRow {
  codigo: string;
  fecha: string;
  cliente: string;
  producto: string;
  modelo: string;
  talla: string;
  cantidad: number;
  precio: number;
  subtotal: number;
  importe: number;
}

interface QueryFilters {
  from: string;
  to: string;
  clientId: string;
  productId: string;
  categoryId: string;
  status: string;
  periodMode: PeriodMode;
}

const initialRange = monthRange();

const initialQuery: QueryFilters = {
  from: initialRange.from,
  to: initialRange.to,
  clientId: '',
  productId: '',
  categoryId: '',
  status: 'Todas',
  periodMode: 'Mensual',
};

const periodRange = (mode: PeriodMode): { from: string; to: string } => {
  const now = new Date();
  if (mode === 'Diario') {
    return { from: formatDateInput(now), to: formatDateInput(now) };
  }
  if (mode === 'Semanal') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { from: formatDateInput(start), to: formatDateInput(now) };
  }
  if (mode === 'Anual') {
    return {
      from: formatDateInput(new Date(now.getFullYear(), 0, 1)),
      to: formatDateInput(now),
    };
  }
  return monthRange(now);
};

export default function ReporteVentasScreen() {
  const router = useRouter();
  const { isDesktop } = useAdminLayout();
  const { user, isAdmin } = useAuth();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { sales, saleDetails, isLoading } = useSales();
  const { products, variants } = useProducts();
  const { categorias, tallas } = useCatalogs();
  const { clients } = useClients();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [clientId, setClientId] = useState('');
  const [productId, setProductId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('Todas');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('Mensual');
  const [query, setQuery] = useState<QueryFilters>(initialQuery);

  const clientOptions = useMemo(
    () => [
      { label: 'Todos los clientes', value: '' },
      ...clients.map(item => ({ label: clientDisplayName(item), value: String(item.id) })),
    ],
    [clients],
  );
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

  const report = useMemo(() => {
    const range = validateRange(query.from, query.to);
    if (!range.valid || !range.start || !range.end) {
      return {
        valid: false,
        error: range.error,
        rows: [] as SaleReportRow[],
        total: 0,
        units: 0,
        salesCount: 0,
        buckets: [] as { label: string; value: number }[],
      };
    }

    const start = range.start;
    const end = range.end;
    const buckets = buildPeriodBuckets(start, end, query.periodMode);
    const bucketTotals = buckets.map(() => 0);
    const salesById = new Map(sales.map(sale => [sale.id, sale]));
    const matchedSales = new Set<number>();
    const rows: SaleReportRow[] = [];
    let total = 0;
    let units = 0;

    for (const detail of saleDetails) {
      const sale = salesById.get(detail.id_venta);
      if (!sale) continue;
      if (query.status !== 'Todas' && sale.estado !== query.status) continue;
      const date = new Date(sale.fecha);
      if (date < start || date > end) continue;
      if (query.clientId && String(sale.id_cliente ?? '') !== query.clientId) continue;

      const variant = variants.find(item => item.id === detail.id_variante);
      const product = products.find(item => item.id === variant?.id_producto);
      if (!variant || !product) continue;
      if (query.productId && String(product.id) !== query.productId) continue;
      if (query.categoryId && String(product.id_categoria) !== query.categoryId) continue;

      const client = clients.find(item => item.id === sale.id_cliente);
      const factor = Number(sale.subtotal) > 0 ? Number(sale.total) / Number(sale.subtotal) : 1;
      const importe = Number(detail.subtotal) * factor;

      matchedSales.add(sale.id);
      total += importe;
      units += detail.cantidad;
      rows.push({
        codigo: sale.comprobante ?? `V-${sale.id}`,
        fecha: date.toLocaleDateString('es-PE'),
        cliente: client ? clientDisplayName(client) : 'Cliente varios',
        producto: variant.codigo_barras ?? `VAR-${variant.id}`,
        modelo: product.nombre,
        talla: tallas.find(item => item.id === variant.id_talla)?.numero_talla ?? '—',
        cantidad: detail.cantidad,
        precio: Number(detail.precio_unitario),
        subtotal: Number(detail.subtotal),
        importe,
      });

      const bucket = findBucket(buckets, date);
      if (bucket) {
        const index = buckets.indexOf(bucket);
        bucketTotals[index] += importe;
      }
    }

    rows.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

    return {
      valid: true,
      error: undefined,
      rows,
      total,
      units,
      salesCount: matchedSales.size,
      buckets: buckets.map((bucket, index) => ({
        label: bucket.label,
        value: bucketTotals[index],
      })),
    };
  }, [
    query,
    sales,
    saleDetails,
    variants,
    products,
    tallas,
    clients,
  ]);

  if (!isAdmin && !user?.modules?.includes('Ventas')) {
    return (
      <AdminPage
        active="Reportes"
        title="Reporte de Ventas"
        subtitle="Consulta el detalle de ventas."
        tabs={reportesTabs('ventas', { isAdmin, modules: user?.modules ?? [] })}
      >
        <AccessRestricted
          message="El Reporte de Ventas está disponible para administradores y usuarios con el módulo Ventas."
          onBack={() => router.replace('/(admin)/ventas/carrito' as any)}
        />
      </AdminPage>
    );
  }

  const columns: DataTableColumn<SaleReportRow>[] = [
    {
      key: 'codigo',
      label: 'Código de venta',
      flex: 1.2,
      render: row => <Text style={S.textBold}>{row.codigo}</Text>,
    },
    {
      key: 'fecha',
      label: 'Fecha',
      flex: 1,
      render: row => <Text style={S.text}>{row.fecha}</Text>,
    },
    {
      key: 'cliente',
      label: 'Cliente',
      flex: 1.6,
      render: row => <Text style={S.text}>{row.cliente}</Text>,
    },
    {
      key: 'producto',
      label: 'Producto',
      flex: 1.2,
      render: row => <Text style={S.text}>{row.producto}</Text>,
    },
    {
      key: 'modelo',
      label: 'Modelo',
      flex: 1.5,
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
      label: 'Cant.',
      flex: 0.6,
      align: 'center',
      render: row => <Text style={S.text}>{row.cantidad}</Text>,
    },
    {
      key: 'precio',
      label: 'P. Unit.',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.precio.toFixed(2)}</Text>,
    },
    {
      key: 'subtotal',
      label: 'Subtotal',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.subtotal.toFixed(2)}</Text>,
    },
    {
      key: 'importe',
      label: 'Importe total',
      flex: 1,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.importe.toFixed(2)}</Text>,
    },
  ];

  const runSearch = () => {
    const range = validateRange(from, to);
    if (!range.valid) {
      showAlert('warning', 'Filtros inválidos', range.error ?? 'Revisa las fechas.');
      return;
    }
    const nextQuery: QueryFilters = {
      from,
      to,
      clientId,
      productId,
      categoryId,
      status,
      periodMode,
    };
    setQuery(nextQuery);
  };

  const clearFilters = () => {
    const range = monthRange();
    setFrom(range.from);
    setTo(range.to);
    setClientId('');
    setProductId('');
    setCategoryId('');
    setStatus('Todas');
    setPeriodMode('Mensual');
    setQuery(initialQuery);
  };

  const applyPeriod = (mode: PeriodMode) => {
    const range = periodRange(mode);
    setPeriodMode(mode);
    setFrom(range.from);
    setTo(range.to);
    setQuery({
      from: range.from,
      to: range.to,
      clientId,
      productId,
      categoryId,
      status,
      periodMode: mode,
    });
  };

  const exportRows = () =>
    report.rows.map(row => [
      row.codigo,
      row.fecha,
      row.cliente,
      row.producto,
      row.modelo,
      row.talla,
      row.cantidad,
      row.precio.toFixed(2),
      row.subtotal.toFixed(2),
      row.importe.toFixed(2),
    ]);

  const headers = [
    'Código de venta',
    'Fecha',
    'Cliente',
    'Producto',
    'Modelo',
    'Talla',
    'Cantidad',
    'Precio unitario',
    'Subtotal',
    'Importe total',
  ];

  const ensureRows = (): boolean => {
    if (!report.valid) {
      showAlert('warning', 'Filtros inválidos', report.error ?? 'Revisa las fechas.');
      return false;
    }
    if (report.rows.length === 0) {
      showAlert(
        'info',
        'Sin resultados',
        'No se encontraron registros de ventas que coincidan con los filtros seleccionados.',
      );
      return false;
    }
    return true;
  };

  return (
    <AdminPage
      active="Reportes"
      title="Reporte de Ventas"
      subtitle={`Consulta el detalle de ventas para ${user?.name ?? 'el negocio'}.`}
      tabs={reportesTabs('ventas', { isAdmin, modules: user?.modules ?? [] })}
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del reporte">
          <View style={S.row}>
            <TextField label="Fecha inicial" value={from} onChangeText={setFrom} style={S.field} />
            <TextField label="Fecha final" value={to} onChangeText={setTo} style={S.field} />
            <SelectField
              label="Cliente"
              value={clientId}
              options={clientOptions}
              onChange={setClientId}
              style={S.fieldWide}
            />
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
            <SelectField
              label="Estado"
              value={status}
              options={[
                { label: 'Todas', value: 'Todas' },
                { label: 'Completada', value: 'Completada' },
                { label: 'Anulada', value: 'Anulada' },
              ]}
              onChange={setStatus}
              style={S.field}
            />
          </View>

          <View style={styles.periodRow}>
            <Text style={styles.periodLabel}>Periodo rápido:</Text>
            {PERIOD_MODES.map(mode => (
              <AdminButton
                key={mode}
                label={mode}
                size="sm"
                variant={periodMode === mode ? 'primary' : 'secondary'}
                onPress={() => applyPeriod(mode)}
              />
            ))}
            <SelectField
              label="Agrupar por"
              value={periodMode}
              options={PERIOD_MODES.map(item => ({ label: item, value: item }))}
              onChange={value => setPeriodMode(value as PeriodMode)}
              style={styles.periodSelect}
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
                    `reporte-ventas-${new Date().toISOString().slice(0, 10)}`,
                    'Ventas',
                    headers,
                    exportRows(),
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
                    title: 'Reporte de Ventas',
                    subtitle: `Periodo ${query.from} al ${query.to}`,
                    headers,
                    rows: exportRows(),
                    summary: [
                      { label: 'Total vendido', value: `S/ ${report.total.toFixed(2)}` },
                      { label: 'Pares vendidos', value: String(report.units) },
                      { label: 'Ventas', value: String(report.salesCount) },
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
              onPress={() => router.replace('/(admin)/ventas/carrito' as any)}
            />
          </View>

          <Text style={[styles.hint, !report.valid && styles.hintError]}>
            {report.valid
              ? 'Usa Buscar para aplicar los filtros. Los campos vacíos no restringen la consulta.'
              : report.error}
          </Text>
        </AdminCard>

        <View style={S.kpiGrid}>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Importe total</Text>
            <Text style={S.kpiValue}>S/ {report.total.toFixed(2)}</Text>
          </AdminCard>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Pares vendidos</Text>
            <Text style={S.kpiValue}>{report.units}</Text>
          </AdminCard>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Ventas</Text>
            <Text style={S.kpiValue}>{report.salesCount}</Text>
          </AdminCard>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Promedio</Text>
            <Text style={S.kpiValue}>
              S/ {report.salesCount > 0 ? (report.total / report.salesCount).toFixed(2) : '0.00'}
            </Text>
          </AdminCard>
        </View>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col60}>
            <AdminCard title="Hoja · Detalle de ventas">
              <DataTable
                columns={columns}
                rows={report.rows}
                loading={isLoading}
                keyExtractor={(row, index) => `${row.codigo}-${row.producto}-${index}`}
                minWidth={1100}
                emptyText="No se encontraron resultados"
                emptyHint="Ajusta los filtros y vuelve a presionar Buscar."
              />
            </AdminCard>
          </View>
          <View style={S.col40}>
            <AdminCard title="Ventas por periodo">
              {report.buckets.length === 0 || report.total === 0 ? (
                <Text style={styles.emptyChart}>Sin ventas para graficar en el periodo.</Text>
              ) : (
                <BarChart
                  data={report.buckets}
                  color={ADMIN.active}
                  valueFormatter={value => `S/ ${Math.round(value)}`}
                />
              )}
            </AdminCard>
          </View>
        </View>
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
  periodRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  periodLabel: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    paddingBottom: 12,
  },
  periodSelect: {
    width: 170,
    marginLeft: 'auto',
  },
  emptyChart: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    paddingVertical: 30,
    textAlign: 'center',
  },
  today: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
  },
});
