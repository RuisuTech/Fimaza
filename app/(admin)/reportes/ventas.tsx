import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import DataTable, { DataTableColumn } from '@/components/admin/DataTable';
import AlertModal from '@/components/AlertModal';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAdminAlert } from '@/hooks/useAdminAlert';
import { useProducts } from '@/context/ProductsContext';
import { useSales } from '@/context/SalesContext';
import { useUsers } from '@/context/UsersContext';
import { exportCsv } from '@/lib/export';

interface ReportRow {
  producto: string;
  pares: number;
  importe: number;
}

const parseDate = (value: string, endOfDay = false) => {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
  );
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatInputDate = (date: Date) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
};

const startOfCurrentMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
};

const localDayKey = (date: Date) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

export default function ReporteVentasScreen() {
  const { isDesktop, isMobile } = useAdminLayout();
  const { alert, showAlert, closeAlert } = useAdminAlert();
  const { sales, saleDetails, isLoading } = useSales();
  const { products, variants } = useProducts();
  const { employees } = useUsers();
  const [from, setFrom] = useState(formatInputDate(startOfCurrentMonth()));
  const [to, setTo] = useState(formatInputDate(new Date()));
  const [product, setProduct] = useState<string>('');
  const [seller, setSeller] = useState<string>('');

  const productOptions = [
    { label: 'Todos los productos', value: '' },
    ...products.map(item => ({ label: item.nombre, value: String(item.id) })),
  ];
  const sellerOptions = [
    { label: 'Todos los vendedores', value: '' },
    ...employees.map(item => ({
      label: `${item.nombres} ${item.apellidos}`,
      value: String(item.id),
    })),
  ];

  const report = useMemo(() => {
    const start = parseDate(from);
    const end = parseDate(to, true);
    const rangeValid = Boolean(start && end && start <= end);
    if (!start || !end || !rangeValid) {
      return {
        rangeValid: false,
        total: 0,
        boletas: 0,
        pairs: 0,
        ticket: 0,
        rows: [] as ReportRow[],
        bars: [] as { label: string; value: number }[],
      };
    }

    const salesById = new Map(sales.map(sale => [sale.id, sale]));
    const matchedSales = new Set<number>();
    const rowsMap = new Map<string, ReportRow>();
    const daily = new Map<string, number>();
    let total = 0;
    let pairs = 0;

    for (const detail of saleDetails) {
      const sale = salesById.get(detail.id_venta);
      if (!sale) continue;
      if (seller && String(sale.id_empleado) !== seller) continue;
      const saleDate = new Date(sale.fecha);
      if (saleDate < start || saleDate > end) continue;

      const variant = variants.find(item => item.id === detail.id_variante);
      const productItem = products.find(item => item.id === variant?.id_producto);
      if (!productItem) continue;
      if (product && String(productItem.id) !== product) continue;

      const factor = sale.subtotal > 0 ? Number(sale.total) / Number(sale.subtotal) : 1;
      const importe = Number(detail.subtotal) * factor;

      matchedSales.add(sale.id);
      total += importe;
      pairs += detail.cantidad;
      const current = rowsMap.get(productItem.nombre) ?? {
        producto: productItem.nombre,
        pares: 0,
        importe: 0,
      };
      current.pares += detail.cantidad;
      current.importe += importe;
      rowsMap.set(productItem.nombre, current);

      const key = localDayKey(saleDate);
      daily.set(key, (daily.get(key) ?? 0) + importe);
    }

    const dayMs = 24 * 60 * 60 * 1000;
    const firstDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const lastDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    const totalDays = Math.max(1, Math.floor((lastDay.getTime() - firstDay.getTime()) / dayMs) + 1);
    const bucketCount = Math.min(12, totalDays);
    const bucketSize = Math.ceil(totalDays / bucketCount);
    const buckets = Math.ceil(totalDays / bucketSize);

    const bars = Array.from({ length: buckets }, (_, index) => {
      const bucketStart = new Date(firstDay);
      bucketStart.setDate(firstDay.getDate() + index * bucketSize);
      const bucketEnd = new Date(bucketStart);
      bucketEnd.setDate(bucketStart.getDate() + bucketSize);

      let value = 0;
      for (const [key, amount] of daily) {
        const [year, month, day] = key.split('-').map(Number);
        const date = new Date(year, month - 1, day, 12);
        if (date >= bucketStart && date < bucketEnd) value += amount;
      }

      return {
        label: `${String(bucketStart.getDate()).padStart(2, '0')}/${String(
          bucketStart.getMonth() + 1,
        ).padStart(2, '0')}`,
        value,
      };
    });

    return {
      rangeValid: true,
      total,
      boletas: matchedSales.size,
      pairs,
      ticket: matchedSales.size > 0 ? total / matchedSales.size : 0,
      rows: Array.from(rowsMap.values()),
      bars,
    };
  }, [sales, saleDetails, products, variants, from, to, product, seller]);

  const maxBar = Math.max(1, ...report.bars.map(bar => bar.value));

  const columns: DataTableColumn<ReportRow>[] = [
    {
      key: 'producto',
      label: 'Producto',
      flex: 2.4,
      render: row => <Text style={S.textBold}>{row.producto}</Text>,
    },
    {
      key: 'pares',
      label: 'Pares',
      flex: 0.8,
      align: 'center',
      render: row => <Text style={S.text}>{row.pares}</Text>,
    },
    {
      key: 'importe',
      label: 'Importe',
      flex: 1.2,
      align: 'right',
      render: row => <Text style={S.textBold}>S/ {row.importe.toFixed(2)}</Text>,
    },
  ];

  const kpis = [
    { label: 'Ventas del periodo', value: `S/ ${report.total.toFixed(2)}` },
    { label: 'Boletas emitidas', value: String(report.boletas) },
    { label: 'Pares vendidos', value: String(report.pairs) },
    { label: 'Ticket promedio', value: `S/ ${report.ticket.toFixed(2)}` },
  ];

  return (
    <AdminPage
      active="Reportes"
      title="Reporte de ventas"
      subtitle="Filtra el periodo y revisa el comportamiento de las ventas."
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del reporte">
          <View style={S.row}>
            <TextField label="Desde" value={from} onChangeText={setFrom} style={S.field} />
            <TextField label="Hasta" value={to} onChangeText={setTo} style={S.field} />
            <SelectField
              label="Producto"
              value={product}
              options={productOptions}
              onChange={setProduct}
              style={S.fieldWide}
            />
            <SelectField
              label="Vendedor"
              value={seller}
              options={sellerOptions}
              onChange={setSeller}
              style={S.field}
            />
            <AdminButton
              label="Limpiar filtros"
              variant="secondary"
              icon="refresh-outline"
              onPress={() => {
                setFrom(formatInputDate(startOfCurrentMonth()));
                setTo(formatInputDate(new Date()));
                setProduct('');
                setSeller('');
              }}
            />
            <AdminButton
              label="Exportar"
              variant="secondary"
              icon="download-outline"
              onPress={async () => {
                try {
                  await exportCsv(
                    `reporte-ventas-${new Date().toISOString().slice(0, 10)}.csv`,
                    [
                      ['Producto', 'Pares', 'Importe'],
                      ...report.rows.map(row => [row.producto, row.pares, row.importe.toFixed(2)]),
                    ],
                  );
                  showAlert('success', 'Exportación completa', 'El CSV del reporte fue generado.');
                } catch (error) {
                  showAlert(
                    'error',
                    'No se pudo exportar',
                    error instanceof Error ? error.message : 'Error al generar el CSV.',
                  );
                }
              }}
            />
          </View>
          <Text style={[styles.rangeHint, !report.rangeValid && styles.rangeError]}>
            {report.rangeValid
              ? 'El reporte se actualiza automáticamente con los filtros seleccionados.'
              : 'Usa el formato DD/MM/AAAA y asegúrate de que “Desde” sea anterior a “Hasta”.'}
          </Text>
        </AdminCard>

        <View style={S.kpiGrid}>
          {kpis.map(kpi => (
            <AdminCard key={kpi.label} style={S.kpiCard}>
              <Text style={S.kpiLabel}>{kpi.label}</Text>
              <Text style={[S.kpiValue, isMobile && styles.kpiValueMobile]}>{kpi.value}</Text>
            </AdminCard>
          ))}
        </View>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col50}>
            <AdminCard title="Hoja · Ventas por producto">
              <DataTable
                columns={columns}
                rows={report.rows}
                loading={isLoading}
                keyExtractor={row => row.producto}
                minWidth={420}
                emptyText="Sin ventas en el periodo."
              />
            </AdminCard>
          </View>

          <View style={S.col50}>
            <AdminCard title="Ventas por día del periodo">
              {report.bars.length === 0 ? (
                <Text style={styles.chartEmpty}>Corrige el periodo para ver el gráfico.</Text>
              ) : (
                <View style={styles.chart}>
                  {report.bars.map((bar, index) => (
                    <View key={`${bar.label}-${index}`} style={styles.barItem}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.bar,
                            { height: Math.max(4, (bar.value / maxBar) * 130) },
                          ]}
                        />
                      </View>
                      <Text style={styles.barLabel}>{bar.label}</Text>
                    </View>
                  ))}
                </View>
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
  kpiValueMobile: {
    fontSize: 22,
  },
  rangeHint: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    marginTop: 10,
    lineHeight: 17,
  },
  rangeError: {
    color: '#b91c1c',
  },
  chartEmpty: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    paddingVertical: 40,
    textAlign: 'center',
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    height: 180,
    paddingTop: 10,
  },
  barItem: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  barTrack: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '62%',
    minWidth: 14,
    borderRadius: 6,
    backgroundColor: ADMIN.active,
  },
  barLabel: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
});
