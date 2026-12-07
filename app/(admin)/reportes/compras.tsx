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
import { reportesTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize } from '@/constants/theme';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useAuth } from '@/context/AuthContext';
import { useProducts } from '@/context/ProductsContext';
import { usePurchases } from '@/context/PurchasesContext';
import { useSuppliers } from '@/context/SuppliersContext';
import { monthRange, validateRange } from '@/lib/dates';
import { buildReportHtml, exportExcel, exportPdf } from '@/lib/export';

interface PurchaseReportRow {
  orden: string;
  fecha: string;
  proveedor: string;
  codigo: string;
  producto: string;
  cantidad: number;
  precio: number;
  total: number;
}

interface QueryFilters {
  from: string;
  to: string;
  supplierId: string;
}

const initialRange = monthRange();

export default function ReporteComprasScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { orders, orderDetails, isLoading } = usePurchases();
  const { suppliers } = useSuppliers();
  const { products, variants } = useProducts();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [supplierId, setSupplierId] = useState('');
  const [query, setQuery] = useState<QueryFilters | null>(null);

  const supplierOptions = useMemo(
    () => [
      { label: 'Todos los proveedores', value: '' },
      ...suppliers.map(item => ({ label: item.razon_social, value: String(item.id) })),
    ],
    [suppliers],
  );

  const report = useMemo(() => {
    if (!query) {
      return { valid: true, error: undefined, rows: [] as PurchaseReportRow[], total: 0 };
    }
    const range = validateRange(query.from, query.to);
    if (!range.valid || !range.start || !range.end) {
      return {
        valid: false,
        error: range.error,
        rows: [] as PurchaseReportRow[],
        total: 0,
      };
    }

    const start = range.start;
    const end = range.end;
    const ordersById = new Map(orders.map(order => [order.id, order]));
    const rows: PurchaseReportRow[] = [];
    let total = 0;

    for (const detail of orderDetails) {
      const order = ordersById.get(detail.id_orden);
      if (!order) continue;
      const date = new Date(`${order.fecha}T12:00:00`);
      if (date < start || date > end) continue;
      if (query.supplierId && String(order.id_proveedor) !== query.supplierId) continue;

      const variant = variants.find(item => item.id === detail.id_variante);
      const product = products.find(item => item.id === variant?.id_producto);
      if (!product) continue;
      const supplier = suppliers.find(item => item.id === order.id_proveedor);
      const subtotal = Number(detail.subtotal);
      total += subtotal;
      rows.push({
        orden: order.numero,
        fecha: order.fecha,
        proveedor: supplier?.razon_social ?? 'Proveedor',
        codigo: variant?.codigo_barras ?? `VAR-${detail.id_variante}`,
        producto: product.nombre,
        cantidad: detail.cantidad,
        precio: Number(detail.precio_unitario),
        total: subtotal,
      });
    }

    rows.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    return { valid: true, error: undefined, rows, total };
  }, [query, orders, orderDetails, suppliers, products, variants]);

  if (!isAdmin && !user?.modules?.includes('Compras')) {
    return (
      <AdminPage
        active="Reportes"
        title="Reporte de Compras"
        subtitle="Compras realizadas por periodo y proveedor."
        tabs={reportesTabs('compras', { isAdmin, modules: user?.modules ?? [] })}
      >
        <AccessRestricted
          message="El Reporte de Compras está disponible para administradores y usuarios con el módulo Compras."
          onBack={() => router.replace('/(admin)/compras/pedidos' as any)}
        />
      </AdminPage>
    );
  }

  const columns: DataTableColumn<PurchaseReportRow>[] = [
    {
      key: 'orden',
      label: 'N° Orden',
      flex: 1.1,
      render: row => <Text style={S.textBold}>{row.orden}</Text>,
    },
    {
      key: 'fecha',
      label: 'Fecha compra',
      flex: 1,
      render: row => <Text style={S.text}>{row.fecha}</Text>,
    },
    {
      key: 'proveedor',
      label: 'Proveedor',
      flex: 1.8,
      render: row => <Text style={S.text}>{row.proveedor}</Text>,
    },
    {
      key: 'codigo',
      label: 'Código',
      flex: 1,
      render: row => <Text style={S.text}>{row.codigo}</Text>,
    },
    {
      key: 'producto',
      label: 'Producto',
      flex: 1.7,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'cantidad',
      label: 'Cantidad',
      flex: 0.8,
      align: 'center',
      render: row => <Text style={S.text}>{row.cantidad}</Text>,
    },
    {
      key: 'precio',
      label: 'Precio',
      flex: 0.9,
      align: 'right',
      render: row => <Text style={S.text}>S/ {row.precio.toFixed(2)}</Text>,
    },
    {
      key: 'total',
      label: 'Total',
      flex: 1,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.total.toFixed(2)}</Text>,
    },
  ];

  const headers = [
    'N° Orden',
    'Fecha compra',
    'Proveedor',
    'Código',
    'Producto',
    'Cantidad',
    'Precio',
    'Total',
  ];

  const exportRows = () =>
    report.rows.map(row => [
      row.orden,
      row.fecha,
      row.proveedor,
      row.codigo,
      row.producto,
      row.cantidad,
      row.precio.toFixed(2),
      row.total.toFixed(2),
    ]);

  const runSearch = () => {
    if (!from.trim() || !to.trim()) {
      showAlert(
        'warning',
        'Fechas obligatorias',
        'Debes ingresar la Fecha Inicial y la Fecha Final para consultar.',
      );
      return;
    }
    const range = validateRange(from, to);
    if (!range.valid) {
      showAlert('warning', 'Filtros inválidos', range.error ?? 'Revisa las fechas.');
      return;
    }
    setQuery({ from, to, supplierId });
  };

  const clearFilters = () => {
    const range = monthRange();
    setFrom(range.from);
    setTo(range.to);
    setSupplierId('');
    setQuery(null);
  };

  const ensureRows = (): boolean => {
    if (!query) {
      showAlert('warning', 'Consulta pendiente', 'Presiona Consultar para generar el reporte.');
      return false;
    }
    if (!report.valid) {
      showAlert('warning', 'Filtros inválidos', report.error ?? 'Revisa las fechas.');
      return false;
    }
    if (report.rows.length === 0) {
      showAlert(
        'info',
        'Sin resultados',
        'No existen compras registradas en el intervalo y proveedor seleccionados.',
      );
      return false;
    }
    return true;
  };

  return (
    <AdminPage
      active="Reportes"
      title="Reporte de Compras"
      subtitle={`Compras realizadas por periodo y proveedor · ${user?.name ?? 'Compras'}.`}
      tabs={reportesTabs('compras', { isAdmin, modules: user?.modules ?? [] })}
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del reporte">
          <View style={S.row}>
            <TextField
              label="Fecha inicial *"
              value={from}
              onChangeText={setFrom}
              placeholder="DD/MM/AAAA"
              style={S.field}
            />
            <TextField
              label="Fecha final *"
              value={to}
              onChangeText={setTo}
              placeholder="DD/MM/AAAA"
              style={S.field}
            />
            <SelectField
              label="Proveedor"
              value={supplierId}
              options={supplierOptions}
              onChange={setSupplierId}
              style={S.fieldWide}
            />
          </View>

          <View style={S.actionsRow}>
            <AdminButton label="Consultar" icon="search-outline" onPress={runSearch} />
            <AdminButton
              label="Limpiar"
              variant="secondary"
              icon="refresh-outline"
              onPress={clearFilters}
            />
            <AdminButton
              label="Exportar PDF"
              variant="secondary"
              icon="document-text-outline"
              onPress={async () => {
                if (!ensureRows() || !query) return;
                try {
                  const html = buildReportHtml({
                    title: 'Reporte de Compras',
                    subtitle: `Periodo ${query.from} al ${query.to}`,
                    headers,
                    rows: exportRows(),
                    summary: [
                      { label: 'Total comprado', value: `S/ ${report.total.toFixed(2)}` },
                      { label: 'Líneas', value: String(report.rows.length) },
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
              label="Exportar Excel"
              variant="secondary"
              icon="grid-outline"
              onPress={async () => {
                if (!ensureRows()) return;
                try {
                  await exportExcel(
                    `reporte-compras-${new Date().toISOString().slice(0, 10)}`,
                    'Compras',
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
              label="Imprimir"
              variant="secondary"
              icon="print-outline"
              onPress={async () => {
                if (!ensureRows() || !query) return;
                try {
                  const html = buildReportHtml({
                    title: 'Reporte de Compras',
                    subtitle: `Periodo ${query.from} al ${query.to}`,
                    headers,
                    rows: exportRows(),
                    summary: [
                      { label: 'Total comprado', value: `S/ ${report.total.toFixed(2)}` },
                      { label: 'Líneas', value: String(report.rows.length) },
                    ],
                  });
                  await exportPdf(html);
                } catch (error) {
                  showAlert(
                    'error',
                    'No se pudo imprimir',
                    error instanceof Error ? error.message : 'Error al preparar la impresión.',
                  );
                }
              }}
            />
            <AdminButton
              label="Cancelar"
              variant="secondary"
              icon="close-outline"
              onPress={clearFilters}
            />
            <AdminButton
              label="Retornar"
              variant="secondary"
              icon="arrow-back-outline"
              onPress={() => router.replace('/(admin)/compras/pedidos' as any)}
            />
          </View>
          <Text style={[styles.hint, query && !report.valid && styles.hintError]}>
            {query && !report.valid
              ? report.error
              : 'Las fechas son obligatorias. Usa el formato DD/MM/AAAA.'}
          </Text>
        </AdminCard>

        <View style={S.kpiGrid}>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Total comprado</Text>
            <Text style={S.kpiValue}>S/ {report.total.toFixed(2)}</Text>
          </AdminCard>
          <AdminCard style={S.kpiCard}>
            <Text style={S.kpiLabel}>Líneas de compra</Text>
            <Text style={S.kpiValue}>{report.rows.length}</Text>
          </AdminCard>
        </View>

        <AdminCard title="Hoja · Compras del periodo">
          <DataTable
            columns={columns}
            rows={report.rows}
            loading={isLoading}
            keyExtractor={(row, index) => `${row.orden}-${row.codigo}-${index}`}
            minWidth={980}
            emptyText={
              query
                ? 'No se encontraron resultados'
                : 'Presiona Consultar para generar el reporte'
            }
            emptyHint="Verifica el rango de fechas o el proveedor seleccionado."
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
