import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import AccessRestricted from '@/components/admin/AccessRestricted';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import GroupedBarChart from '@/components/charts/GroupedBarChart';
import LineChart from '@/components/charts/LineChart';
import BarChart from '@/components/charts/BarChart';
import PieChart from '@/components/charts/PieChart';
import ChartLegend from '@/components/charts/ChartLegend';
import KpiCard from '@/components/dashboards/KpiCard';
import SummaryCard, { type SummaryItem } from '@/components/dashboards/SummaryCard';
import FilterChips, { type ActiveFilter } from '@/components/dashboards/FilterChips';
import DashboardToolbar from '@/components/dashboards/DashboardToolbar';
import { almacenTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAuth } from '@/context/AuthContext';
import { useCatalogs } from '@/context/CatalogsContext';
import { useProducts } from '@/context/ProductsContext';
import { useWarehouse } from '@/context/WarehouseContext';
import {
  buildPeriodBuckets,
  findBucket,
  monthRange,
  PERIOD_MODES,
  type PeriodMode,
  validateRange,
} from '@/lib/dates';

const initialRange = monthRange();

export default function AlmacenDashboardScreen() {
  const router = useRouter();
  const { isDesktop } = useAdminLayout();
  const { user, isAdmin } = useAuth();
  const { products, variants, inventory, isLoading } = useProducts();
  const { categorias, tallas, marcas } = useCatalogs();
  const { movements, refresh } = useWarehouse();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('Mensual');
  const [productId, setProductId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sizeId, setSizeId] = useState('');
  const [model, setModel] = useState('');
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
  const sizeOptions = useMemo(
    () => [
      { label: 'Todas las tallas', value: '' },
      ...tallas.map(item => ({ label: item.numero_talla, value: String(item.id) })),
    ],
    [tallas],
  );

  const variantIndex = useMemo(() => {
    const map = new Map<
      number,
      { productId: number; productName: string; categoryId: number; size: string; brand: string }
    >();
    for (const variant of variants) {
      const product = products.find(item => item.id === variant.id_producto);
      if (!product) continue;
      map.set(variant.id, {
        productId: product.id,
        productName: product.nombre,
        categoryId: product.id_categoria,
        size: tallas.find(item => item.id === variant.id_talla)?.numero_talla ?? '—',
        brand: marcas.find(item => item.id === product.id_marca)?.nombre_marca ?? '—',
      });
    }
    return map;
  }, [variants, products, tallas, marcas]);

  const report = useMemo(() => {
    const matchesFilters = (variantId: number): boolean => {
      const info = variantIndex.get(variantId);
      if (!info) return false;
      if (productId && String(info.productId) !== productId) return false;
      if (categoryId && String(info.categoryId) !== categoryId) return false;
      if (
        sizeId &&
        info.size !== (tallas.find(item => String(item.id) === sizeId)?.numero_talla ?? '')
      ) {
        return false;
      }
      if (model && !info.productName.toLowerCase().includes(model.trim().toLowerCase())) {
        return false;
      }
      return true;
    };

    const range = validateRange(from, to);
    const empty = {
      valid: range.valid,
      error: range.error,
      totalStock: 0,
      lowStockCount: 0,
      entries: 0,
      exits: 0,
      labels: [] as string[],
      entrySeries: [] as number[],
      exitSeries: [] as number[],
      topEntries: [] as { label: string; value: number }[],
      topExits: [] as { label: string; value: number }[],
      stockByCategory: [] as { label: string; value: number }[],
      lowStock: [] as {
        producto: string;
        talla: string;
        stock: number;
        minimo: number;
      }[],
      movementCount: 0,
    };
    if (!range.valid || !range.start || !range.end) return empty;

    const start = range.start;
    const end = range.end;
    const buckets = buildPeriodBuckets(start, end, periodMode);
    const entryTotals = buckets.map(() => 0);
    const exitTotals = buckets.map(() => 0);
    const entryByProduct = new Map<string, number>();
    const exitByProduct = new Map<string, number>();
    const stockByCategory = new Map<string, number>();
    const lowStock: typeof empty.lowStock = [];
    let totalStock = 0;
    let lowStockCount = 0;
    let entries = 0;
    let exits = 0;
    let movementCount = 0;

    for (const item of inventory) {
      if (!matchesFilters(item.id_variante)) continue;
      totalStock += item.stock_actual;
      const info = variantIndex.get(item.id_variante);
      if (info) {
        const category = categorias.find(categoryItem => categoryItem.id === info.categoryId);
        const categoryName = category?.nombre_categoria ?? 'Sin categoría';
        stockByCategory.set(categoryName, (stockByCategory.get(categoryName) ?? 0) + item.stock_actual);
      }
      if (item.stock_actual <= item.stock_minimo) {
        lowStockCount += 1;
        if (info) {
          lowStock.push({
            producto: info.productName,
            talla: info.size,
            stock: item.stock_actual,
            minimo: item.stock_minimo,
          });
        }
      }
    }

    for (const movement of movements) {
      if (!matchesFilters(movement.id_variante)) continue;
      const date = new Date(movement.fecha);
      if (date < start || date > end) continue;
      movementCount += 1;
      const info = variantIndex.get(movement.id_variante);
      const productName = info?.productName ?? 'Producto';
      const bucket = findBucket(buckets, date);
      const bucketIndex = bucket ? buckets.indexOf(bucket) : -1;

      if (movement.tipo === 'entrada') {
        entries += movement.cantidad;
        entryByProduct.set(productName, (entryByProduct.get(productName) ?? 0) + movement.cantidad);
        if (bucketIndex >= 0) entryTotals[bucketIndex] += movement.cantidad;
      } else if (movement.tipo === 'salida') {
        exits += movement.cantidad;
        exitByProduct.set(productName, (exitByProduct.get(productName) ?? 0) + movement.cantidad);
        if (bucketIndex >= 0) exitTotals[bucketIndex] += movement.cantidad;
      }
    }

    const toSorted = (map: Map<string, number>, limit: number) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([label, value]) => ({ label, value }));

    return {
      valid: true,
      error: undefined,
      totalStock,
      lowStockCount,
      entries,
      exits,
      labels: buckets.map(item => item.label),
      entrySeries: entryTotals,
      exitSeries: exitTotals,
      topEntries: toSorted(entryByProduct, 7),
      topExits: toSorted(exitByProduct, 7),
      stockByCategory: toSorted(stockByCategory, 8),
      lowStock: lowStock.sort((a, b) => a.stock - b.stock).slice(0, 10),
      movementCount,
    };
  }, [
    inventory,
    movements,
    variantIndex,
    categorias,
    tallas,
    from,
    to,
    periodMode,
    productId,
    categoryId,
    sizeId,
    model,
  ]);

  useEffect(() => {
    setUpdatedAt(new Date());
  }, [inventory, movements, from, to, periodMode, productId, categoryId, sizeId, model]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
      setUpdatedAt(new Date());
    } finally {
      setRefreshing(false);
    }
  };

  if (!isAdmin && !user?.modules?.includes('Almacen')) {
    return (
      <AdminPage
        active="Almacén"
        title="Dashboard de Almacén"
        subtitle="Stock, entradas, salidas y productos críticos del almacén."
        tabs={almacenTabs('dashboard')}
      >
        <AccessRestricted
          message="El Dashboard de Almacén está disponible para administradores y usuarios con el módulo Almacén."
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
  if (sizeId) {
    activeFilters.push({
      key: 'talla',
      label: 'Talla',
      value: sizeOptions.find(item => item.value === sizeId)?.label ?? sizeId,
      onClear: () => setSizeId(''),
    });
  }
  if (model.trim()) {
    activeFilters.push({
      key: 'modelo',
      label: 'Modelo',
      value: model.trim(),
      onClear: () => setModel(''),
    });
  }

  const topCategory = report.stockByCategory[0];
  const topExit = report.topExits[0];
  const topEntry = report.topEntries[0];
  const criticalItem = report.lowStock[0];
  const categoryShare =
    topCategory && report.totalStock > 0
      ? Math.round((topCategory.value / report.totalStock) * 100)
      : 0;

  const summaryItems: SummaryItem[] = [];
  if (topCategory) {
    summaryItems.push({
      icon: 'grid-outline',
      tone: 'active',
      title: `Categoría con mayor stock: ${topCategory.label}`,
      detail: `${topCategory.value} pares · ${categoryShare}% del inventario filtrado.`,
    });
  }
  if (topExit) {
    summaryItems.push({
      icon: 'arrow-up-circle-outline',
      tone: 'danger',
      title: `Producto más despachado: ${topExit.label}`,
      detail: `${topExit.value} pares en salidas del periodo.`,
    });
  }
  if (report.lowStockCount > 0 && criticalItem) {
    summaryItems.push({
      icon: 'alert-circle-outline',
      tone: 'warning',
      title: `Stock crítico: ${report.lowStockCount} productos`,
      detail: `El más ajustado es ${criticalItem.producto} (talla ${criticalItem.talla}) con ${criticalItem.stock} pares.`,
    });
  } else if (topEntry) {
    summaryItems.push({
      icon: 'arrow-down-circle-outline',
      tone: 'success',
      title: `Mayor ingreso: ${topEntry.label}`,
      detail: `${topEntry.value} pares ingresados en el periodo.`,
    });
  }

  return (
    <AdminPage
      active="Almacén"
      title="Dashboard de Almacén"
      subtitle={
        report.valid
          ? `Periodo ${from} – ${to} · ${report.totalStock} pares en stock.`
          : 'Stock, entradas, salidas y productos críticos del almacén.'
      }
      tabs={almacenTabs('dashboard')}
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
              <Text style={styles.groupLabel}>Producto</Text>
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
              </View>
            </View>

            <View style={styles.filterGroup}>
              <Text style={styles.groupLabel}>Variante</Text>
              <View style={S.row}>
                <SelectField
                  label="Talla"
                  value={sizeId}
                  options={sizeOptions}
                  onChange={setSizeId}
                  style={S.fieldSmall}
                />
                <TextField
                  label="Modelo"
                  value={model}
                  onChangeText={setModel}
                  placeholder="Buscar modelo…"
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
                    setSizeId('');
                    setModel('');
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

        {report.valid && report.movementCount === 0 ? (
          <AdminCard title="Resultado de la consulta">
            <Text style={styles.empty}>
              No se encontraron movimientos de entrada o salida para el periodo y filtros
              seleccionados.
            </Text>
          </AdminCard>
        ) : null}

        <View style={S.kpiGrid}>
          <KpiCard
            label="Total de productos en stock"
            value={`${report.totalStock} pares`}
            icon="cube-outline"
            tone="active"
            hint="Existencias disponibles"
          />
          <KpiCard
            label="Productos ingresados"
            value={`${report.entries} pares`}
            icon="arrow-down-circle-outline"
            tone="success"
            hint="Entradas del periodo"
          />
          <KpiCard
            label="Productos despachados"
            value={`${report.exits} pares`}
            icon="arrow-up-circle-outline"
            tone="danger"
            hint="Salidas del periodo"
          />
          <KpiCard
            label="Productos con stock mínimo"
            value={String(report.lowStockCount)}
            icon="warning-outline"
            tone="warning"
            hint="Requieren reposición"
          />
        </View>

        {summaryItems.length > 0 ? (
          <SummaryCard title="Hallazgos del periodo" items={summaryItems} />
        ) : null}

        <AdminCard title={`Entradas y salidas por periodo · ${periodMode}`}>
          {report.labels.length === 0 ? (
            <Text style={styles.empty}>Sin datos para graficar.</Text>
          ) : (
            <>
              <ChartLegend
                items={[
                  { name: 'Entradas', color: ADMIN.success },
                  { name: 'Salidas', color: ADMIN.danger },
                ]}
              />
              <GroupedBarChart
                labels={report.labels}
                series={[
                  { name: 'Entradas', color: ADMIN.success, values: report.entrySeries },
                  { name: 'Salidas', color: ADMIN.danger, values: report.exitSeries },
                ]}
              />
            </>
          )}
        </AdminCard>

        <AdminCard title={`Tendencia de entradas y salidas · ${periodMode}`}>
          {report.labels.length === 0 ? (
            <Text style={styles.empty}>Sin datos para graficar.</Text>
          ) : (
            <>
              <ChartLegend
                items={[
                  { name: 'Entradas', color: ADMIN.success },
                  { name: 'Salidas', color: ADMIN.danger },
                ]}
              />
              <LineChart
                labels={report.labels}
                series={[
                  { name: 'Entradas', color: ADMIN.success, values: report.entrySeries },
                  { name: 'Salidas', color: ADMIN.danger, values: report.exitSeries },
                ]}
                height={260}
              />
            </>
          )}
        </AdminCard>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col50}>
            <AdminCard title="Productos con más ingresos">
              {report.topEntries.length === 0 ? (
                <Text style={styles.empty}>Sin ingresos en el periodo.</Text>
              ) : (
                <BarChart
                  data={report.topEntries}
                  color={ADMIN.success}
                  orientation="horizontal"
                />
              )}
            </AdminCard>
          </View>
          <View style={S.col50}>
            <AdminCard title="Productos con más salidas">
              {report.topExits.length === 0 ? (
                <Text style={styles.empty}>Sin salidas en el periodo.</Text>
              ) : (
                <BarChart
                  data={report.topExits}
                  color={ADMIN.danger}
                  orientation="horizontal"
                />
              )}
            </AdminCard>
          </View>
        </View>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col40}>
            <AdminCard title="Distribución del stock por categoría">
              {report.stockByCategory.length === 0 ? (
                <Text style={styles.empty}>Sin stock para graficar.</Text>
              ) : (
                <PieChart
                  data={report.stockByCategory}
                  centerLabel="pares"
                  valueFormatter={value => String(Math.round(value))}
                />
              )}
            </AdminCard>
          </View>
          <View style={S.col60}>
            <AdminCard title="Productos con niveles bajos de existencias">
              {report.lowStock.length === 0 ? (
                <Text style={styles.empty}>
                  No hay productos en stock mínimo con los filtros actuales.
                </Text>
              ) : (
                <View style={styles.lowStockList}>
                  {report.lowStock.map(item => (
                    <View
                      key={`${item.producto}-${item.talla}`}
                      style={styles.lowStockRow}
                    >
                      <View style={styles.lowStockIcon}>
                        <Text style={styles.lowStockIconText}>!</Text>
                      </View>
                      <View style={styles.lowStockInfo}>
                        <Text style={styles.lowStockName}>{item.producto}</Text>
                        <Text style={styles.lowStockMeta}>Talla {item.talla}</Text>
                      </View>
                      <View style={styles.lowStockQty}>
                        <Text style={styles.lowStockValue}>{item.stock}</Text>
                        <Text style={styles.lowStockMin}>mín. {item.minimo}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </AdminCard>
          </View>
        </View>
      </View>

      {isLoading ? <Text style={styles.loading}>Cargando almacén…</Text> : null}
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
  lowStockList: {
    gap: 2,
  },
  lowStockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
  },
  lowStockIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ADMIN.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lowStockIconText: {
    color: ADMIN.danger,
    fontSize: 12,
    fontWeight: FontWeight.bold,
  },
  lowStockInfo: {
    flex: 1,
    minWidth: 0,
  },
  lowStockName: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  lowStockMeta: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
  },
  lowStockQty: {
    alignItems: 'flex-end',
  },
  lowStockValue: {
    color: ADMIN.danger,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  lowStockMin: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
  },
});
