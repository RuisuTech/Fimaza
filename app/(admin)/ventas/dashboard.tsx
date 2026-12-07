import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import AccessRestricted from '@/components/admin/AccessRestricted';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import BarChart from '@/components/charts/BarChart';
import LineChart from '@/components/charts/LineChart';
import PieChart from '@/components/charts/PieChart';
import KpiCard from '@/components/dashboards/KpiCard';
import SummaryCard, { type SummaryItem } from '@/components/dashboards/SummaryCard';
import FilterChips, { type ActiveFilter } from '@/components/dashboards/FilterChips';
import DashboardToolbar from '@/components/dashboards/DashboardToolbar';
import { ventasTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useClients } from '@/context/ClientsContext';
import { useProducts } from '@/context/ProductsContext';
import { useSales } from '@/context/SalesContext';
import { clientDisplayName } from '@/lib/clients';
import {
  buildPeriodBuckets,
  findBucket,
  monthRange,
  PERIOD_MODES,
  type PeriodMode,
  validateRange,
} from '@/lib/dates';

const initialRange = monthRange();

export default function VentasDashboardScreen() {
  const router = useRouter();
  const { isDesktop } = useAdminLayout();
  const { user, isAdmin } = useAuth();
  const { sales, saleDetails, isLoading, refresh } = useSales();
  const { products, variants } = useProducts();
  const { categorias } = useCatalogs();
  const { clients } = useClients();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('Mensual');
  const [productId, setProductId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [updatedAt, setUpdatedAt] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);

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
    const range = validateRange(from, to);
    const empty = {
      valid: range.valid,
      error: range.error,
      total: 0,
      units: 0,
      salesCount: 0,
      average: 0,
      buckets: [] as { label: string; value: number }[],
      topProducts: [] as { label: string; value: number }[],
      topModels: [] as { label: string; value: number }[],
      categories: [] as { label: string; value: number }[],
      topSales: [] as { comprobante: string; cliente: string; total: number }[],
    };
    if (!range.valid || !range.start || !range.end) return empty;

    const start = range.start;
    const end = range.end;
    const buckets = buildPeriodBuckets(start, end, periodMode);
    const bucketTotals = buckets.map(() => 0);
    const productUnits = new Map<string, number>();
    const productAmount = new Map<string, number>();
    const categoryAmount = new Map<string, number>();
    const matchedSales = new Set<number>();
    const saleAmounts = new Map<number, number>();
    let total = 0;
    let units = 0;

    const salesById = new Map(sales.map(sale => [sale.id, sale]));

    for (const detail of saleDetails) {
      const sale = salesById.get(detail.id_venta);
      if (!sale) continue;
      if (sale.estado !== 'Completada') continue;

      const saleDate = new Date(sale.fecha);
      if (saleDate < start || saleDate > end) continue;

      const variant = variants.find(item => item.id === detail.id_variante);
      const product = products.find(item => item.id === variant?.id_producto);
      if (!variant || !product) continue;
      if (productId && String(product.id) !== productId) continue;
      if (categoryId && String(product.id_categoria) !== categoryId) continue;

      const factor = Number(sale.subtotal) > 0 ? Number(sale.total) / Number(sale.subtotal) : 1;
      const amount = Number(detail.subtotal) * factor;

      matchedSales.add(sale.id);
      saleAmounts.set(sale.id, (saleAmounts.get(sale.id) ?? 0) + amount);
      total += amount;
      units += detail.cantidad;
      productUnits.set(product.nombre, (productUnits.get(product.nombre) ?? 0) + detail.cantidad);
      productAmount.set(product.nombre, (productAmount.get(product.nombre) ?? 0) + amount);
      const category = categorias.find(item => item.id === product.id_categoria);
      const categoryName = category?.nombre_categoria ?? 'Sin categoría';
      categoryAmount.set(categoryName, (categoryAmount.get(categoryName) ?? 0) + amount);

      const bucket = findBucket(buckets, saleDate);
      if (bucket) {
        const index = buckets.indexOf(bucket);
        bucketTotals[index] += amount;
      }
    }

    const toSorted = (map: Map<string, number>, limit: number) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([label, value]) => ({ label, value }));

    const topSales = Array.from(saleAmounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([saleId, amount]) => {
        const sale = salesById.get(saleId);
        const client = clients.find(item => item.id === sale?.id_cliente);
        return {
          comprobante: sale?.comprobante ?? '—',
          cliente: client ? clientDisplayName(client) : 'Cliente varios',
          total: amount,
        };
      });

    return {
      topSales,
      valid: true,
      error: undefined,
      total,
      units,
      salesCount: matchedSales.size,
      average: matchedSales.size > 0 ? total / matchedSales.size : 0,
      buckets: buckets.map((bucket, index) => ({
        label: bucket.label,
        value: bucketTotals[index],
      })),
      topProducts: toSorted(productUnits, 7),
      topModels: toSorted(productAmount, 7),
      categories: toSorted(categoryAmount, 8),
    };
  }, [sales, saleDetails, products, variants, categorias, clients, from, to, periodMode, productId, categoryId]);

  useEffect(() => {
    setUpdatedAt(new Date());
  }, [sales, saleDetails, from, to, periodMode, productId, categoryId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
      setUpdatedAt(new Date());
    } finally {
      setRefreshing(false);
    }
  };

  if (!isAdmin && !user?.modules?.includes('Ventas')) {
    return (
      <AdminPage
        active="Ventas"
        title="Dashboard de Ventas"
        subtitle="Indicadores y tendencias del periodo."
        tabs={ventasTabs('dashboard')}
      >
        <AccessRestricted
          message="El Dashboard de Ventas está disponible para administradores y usuarios con el módulo Ventas."
          onBack={() => router.replace('/(admin)' as any)}
        />
      </AdminPage>
    );
  }

  const currentRange = monthRange();

  const activeFilters: ActiveFilter[] = [];
  if (from !== currentRange.from || to !== currentRange.to) {
    activeFilters.push({
      key: 'rango',
      label: 'Periodo',
      value: `${from} – ${to}`,
      onClear: () => {
        setFrom(currentRange.from);
        setTo(currentRange.to);
      },
    });
  }
  if (periodMode !== 'Mensual') {
    activeFilters.push({
      key: 'agrupacion',
      label: 'Agrupación',
      value: periodMode,
      onClear: () => setPeriodMode('Mensual'),
    });
  }
  if (productId) {
    activeFilters.push({
      key: 'producto',
      label: 'Producto',
      value: productOptions.find(item => item.value === productId)?.label ?? productId,
      onClear: () => setProductId(''),
    });
  }
  if (categoryId) {
    activeFilters.push({
      key: 'categoria',
      label: 'Categoría',
      value: categoryOptions.find(item => item.value === categoryId)?.label ?? categoryId,
      onClear: () => setCategoryId(''),
    });
  }

  const topProduct = report.topProducts[0];
  const topCategory = report.categories[0];
  const topSale = report.topSales[0];
  const categoryShare =
    topCategory && report.total > 0
      ? Math.round((topCategory.value / report.total) * 100)
      : 0;

  const summaryItems: SummaryItem[] = [];
  if (topProduct) {
    summaryItems.push({
      icon: 'pricetags-outline',
      tone: 'active',
      title: `Producto líder: ${topProduct.label}`,
      detail: `${topProduct.value} pares vendidos en el periodo consultado.`,
    });
  }
  if (topCategory) {
    summaryItems.push({
      icon: 'grid-outline',
      tone: 'success',
      title: `Categoría principal: ${topCategory.label}`,
      detail: `S/ ${topCategory.value.toFixed(2)} · ${categoryShare}% del total vendido.`,
    });
  }
  if (topSale) {
    summaryItems.push({
      icon: 'receipt-outline',
      tone: 'warning',
      title: `Venta de mayor importe: ${topSale.comprobante}`,
      detail: `${topSale.cliente} · S/ ${topSale.total.toFixed(2)}.`,
    });
  }

  return (
    <AdminPage
      active="Ventas"
      title="Dashboard de Ventas"
      subtitle={
        report.valid
          ? `Periodo ${from} – ${to} · ${user?.name ?? 'el equipo'}.`
          : 'Indicadores y tendencias del periodo.'
      }
      tabs={ventasTabs('dashboard')}
    >
      <View style={S.stack}>
        <AdminCard title="Filtros del dashboard">
          <View style={styles.filterGroups}>
            <View style={styles.filterGroup}>
              <Text style={styles.groupLabel}>Periodo</Text>
              <View style={S.row}>
                <TextField label="Fecha inicial" value={from} onChangeText={setFrom} style={S.field} />
                <TextField label="Fecha final" value={to} onChangeText={setTo} style={S.field} />
                <SelectField
                  label="Agrupación"
                  value={periodMode}
                  options={PERIOD_MODES.map(item => ({ label: item, value: item }))}
                  onChange={value => setPeriodMode(value as PeriodMode)}
                  style={S.field}
                />
              </View>
            </View>

            <View style={styles.filterGroup}>
              <Text style={styles.groupLabel}>Segmentación</Text>
              <View style={S.row}>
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
                <AdminButton
                  label="Limpiar"
                  variant="secondary"
                  icon="refresh-outline"
                  onPress={() => {
                    setFrom(currentRange.from);
                    setTo(currentRange.to);
                    setPeriodMode('Mensual');
                    setProductId('');
                    setCategoryId('');
                  }}
                />
              </View>
            </View>
          </View>

          <Text style={[styles.hint, !report.valid && styles.hintError]}>
            {report.valid
              ? 'Los indicadores y gráficos se actualizan automáticamente con los filtros.'
              : report.error}
          </Text>

          <FilterChips items={activeFilters} />
          <DashboardToolbar
            updatedAt={updatedAt}
            onRefresh={handleRefresh}
            refreshing={refreshing}
          />
        </AdminCard>

        {!report.valid || report.total === 0 ? (
          <AdminCard title="Resultado de la consulta">
            <Text style={styles.empty}>
              {report.valid
                ? 'No existen registros de ventas para el periodo y filtros consultados.'
                : 'Corrige el rango de fechas para consultar el dashboard.'}
            </Text>
          </AdminCard>
        ) : null}

        <View style={S.kpiGrid}>
          <KpiCard
            label="Total de ventas"
            value={`S/ ${report.total.toFixed(2)}`}
            icon="cash-outline"
            tone="active"
            hint="Importe neto del periodo"
          />
          <KpiCard
            label="Productos vendidos"
            value={`${report.units} pares`}
            icon="pricetags-outline"
            tone="success"
            hint="Unidades despachadas"
          />
          <KpiCard
            label="Número de ventas"
            value={String(report.salesCount)}
            icon="receipt-outline"
            tone="info"
            hint="Transacciones completadas"
          />
          <KpiCard
            label="Promedio de venta"
            value={`S/ ${report.average.toFixed(2)}`}
            icon="stats-chart-outline"
            tone="warning"
            hint="Ticket promedio por venta"
          />
        </View>

        {report.total > 0 && summaryItems.length > 0 ? (
          <SummaryCard title="Hallazgos del periodo" items={summaryItems} />
        ) : null}

        <AdminCard title={`Ventas por periodo · ${periodMode}`}>
          {report.buckets.length === 0 ? (
            <Text style={styles.empty}>Sin datos para graficar.</Text>
          ) : (
            <LineChart
              labels={report.buckets.map(item => item.label)}
              series={[{ name: 'Ventas', color: ADMIN.active, values: report.buckets.map(item => item.value) }]}
              valueFormatter={value => `S/ ${Math.round(value)}`}
              height={260}
            />
          )}
        </AdminCard>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col50}>
            <AdminCard title="Productos más vendidos (pares)">
              {report.topProducts.length === 0 ? (
                <Text style={styles.empty}>Sin productos vendidos en el periodo.</Text>
              ) : (
                <BarChart data={report.topProducts} color={ADMIN.active} orientation="horizontal" />
              )}
            </AdminCard>
          </View>
          <View style={S.col50}>
            <AdminCard title="Ventas por categoría">
              {report.categories.length === 0 ? (
                <Text style={styles.empty}>Sin categorías con ventas.</Text>
              ) : (
                <PieChart
                  data={report.categories.map(item => ({
                    label: item.label,
                    value: item.value,
                  }))}
                  valueFormatter={value => `S/ ${Math.round(value)}`}
                  centerLabel="ventas"
                />
              )}
            </AdminCard>
          </View>
        </View>

        <AdminCard title="Modelos con mayor importe vendido">
          {report.topModels.length === 0 ? (
            <Text style={styles.empty}>Sin modelos vendidos en el periodo.</Text>
          ) : (
            <BarChart
              data={report.topModels}
              color={ADMIN.success}
              orientation="horizontal"
              valueFormatter={value => `S/ ${Math.round(value)}`}
            />
          )}
        </AdminCard>

        <AdminCard title="Ventas con mayor importe en el periodo">
          {report.topSales.length === 0 ? (
            <Text style={styles.empty}>Sin ventas registradas en el periodo.</Text>
          ) : (
            <View style={styles.clientList}>
              {report.topSales.map((item, index) => (
                <View key={item.comprobante} style={styles.clientRow}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>{index + 1}</Text>
                  </View>
                  <View style={styles.clientInfo}>
                    <Text style={styles.clientName}>{item.comprobante}</Text>
                    <Text style={styles.clientMeta}>{item.cliente}</Text>
                  </View>
                  <Text style={styles.saleTotal}>S/ {item.total.toFixed(2)}</Text>
                </View>
              ))}
            </View>
          )}
        </AdminCard>
      </View>

      {isLoading ? <Text style={styles.loading}>Cargando ventas…</Text> : null}
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  filterGroups: {
    gap: Spacing.lg,
  },
  filterGroup: {
    gap: Spacing.sm,
  },
  groupLabel: {
    color: ADMIN.cardHeaderText,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  hint: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 17,
    marginTop: 10,
  },
  hintError: {
    color: ADMIN.danger,
  },
  empty: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    paddingVertical: 22,
    textAlign: 'center',
  },
  loading: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    textAlign: 'right',
    marginTop: Spacing.sm,
  },
  clientList: {
    gap: 2,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: ADMIN.activeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    color: ADMIN.active,
    fontSize: 11,
    fontWeight: FontWeight.bold,
  },
  clientInfo: {
    flex: 1,
    minWidth: 0,
  },
  clientName: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  clientMeta: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
  },
  saleTotal: {
    color: ADMIN.heading,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
});
