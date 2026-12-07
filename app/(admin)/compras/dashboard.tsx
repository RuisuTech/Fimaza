import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import TextField from '@/components/admin/TextField';
import SelectField from '@/components/admin/SelectField';
import BarChart from '@/components/charts/BarChart';
import LineChart from '@/components/charts/LineChart';
import PieChart from '@/components/charts/PieChart';
import KpiCard from '@/components/dashboards/KpiCard';
import SummaryCard, { type SummaryItem } from '@/components/dashboards/SummaryCard';
import FilterChips, { type ActiveFilter } from '@/components/dashboards/FilterChips';
import DashboardToolbar from '@/components/dashboards/DashboardToolbar';
import { comprasTabs } from '@/constants/adminTabs';
import { adminScreenStyles as S } from '@/constants/adminStyles';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAuth } from '@/context/AuthContext';
import { usePurchases } from '@/context/PurchasesContext';
import { useSuppliers } from '@/context/SuppliersContext';
import {
  buildPeriodBuckets,
  findBucket,
  monthRange,
  PERIOD_MODES,
  type PeriodMode,
  validateRange,
} from '@/lib/dates';

const initialRange = monthRange();

export default function ComprasDashboardScreen() {
  const router = useRouter();
  const { isAdmin, user } = useAuth();
  const { isDesktop } = useAdminLayout();
  const { orders, invoices, purchaseOrders, isLoading, refresh } = usePurchases();
  const { suppliers } = useSuppliers();

  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('Mensual');
  const [supplierId, setSupplierId] = useState('');
  const [updatedAt, setUpdatedAt] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);

  const supplierOptions = useMemo(
    () => [
      { label: 'Todos los proveedores', value: '' },
      ...suppliers.map(item => ({ label: item.razon_social, value: String(item.id) })),
    ],
    [suppliers],
  );

  const report = useMemo(() => {
    const range = validateRange(from, to);
    const empty = {
      valid: range.valid,
      error: range.error,
      total: 0,
      pendingOrders: 0,
      invoiceCount: 0,
      invoiceTotal: 0,
      labels: [] as string[],
      series: [] as number[],
      bySupplier: [] as { label: string; value: number }[],
      byState: [] as { label: string; value: number }[],
      records: [] as {
        numero: string;
        proveedor: string;
        fecha: string;
        total: number;
        estado: string;
      }[],
    };
    if (!range.valid || !range.start || !range.end) return empty;

    const start = range.start;
    const end = range.end;
    const buckets = buildPeriodBuckets(start, end, periodMode);
    const totals = buckets.map(() => 0);
    const supplierTotals = new Map<string, number>();
    const stateTotals = new Map<string, number>();
    const records: typeof empty.records = [];
    let total = 0;
    let pendingOrders = 0;
    let invoiceCount = 0;
    let invoiceTotal = 0;

    for (const order of orders) {
      const date = new Date(`${order.fecha}T12:00:00`);
      if (date < start || date > end) continue;
      if (supplierId && String(order.id_proveedor) !== supplierId) continue;
      const supplier = suppliers.find(item => item.id === order.id_proveedor);
      const supplierName = supplier?.razon_social ?? 'Proveedor';
      total += Number(order.total);
      supplierTotals.set(
        supplierName,
        (supplierTotals.get(supplierName) ?? 0) + Number(order.total),
      );
      stateTotals.set(order.estado, (stateTotals.get(order.estado) ?? 0) + 1);
      if (order.estado === 'Emitida') pendingOrders += 1;
      const bucket = findBucket(buckets, date);
      if (bucket) {
        const index = buckets.indexOf(bucket);
        totals[index] += Number(order.total);
      }
      records.push({
        numero: order.numero,
        proveedor: supplierName,
        fecha: order.fecha,
        total: Number(order.total),
        estado: order.estado,
      });
    }

    for (const invoice of invoices) {
      const date = new Date(`${invoice.fecha_emision}T12:00:00`);
      if (date < start || date > end) continue;
      if (supplierId && String(invoice.id_proveedor) !== supplierId) continue;
      invoiceCount += 1;
      invoiceTotal += Number(invoice.monto);
    }

    const toSorted = (map: Map<string, number>, limit: number) =>
      Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([label, value]) => ({ label, value }));

    return {
      valid: true,
      error: undefined,
      total,
      pendingOrders,
      invoiceCount,
      invoiceTotal,
      labels: buckets.map(item => item.label),
      series: totals,
      bySupplier: toSorted(supplierTotals, 8),
      byState: toSorted(stateTotals, 8),
      records: records.sort((a, b) => b.total - a.total).slice(0, 8),
    };
  }, [orders, invoices, suppliers, from, to, periodMode, supplierId]);

  useEffect(() => {
    setUpdatedAt(new Date());
  }, [orders, invoices, from, to, periodMode, supplierId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
      setUpdatedAt(new Date());
    } finally {
      setRefreshing(false);
    }
  };

  if (!isAdmin) {
    return (
      <AdminPage
        active="Compras"
        title="Dashboard de Compras"
        subtitle="Indicadores de compras y proveedores."
        tabs={comprasTabs('dashboard', { isAdmin })}
      >
        <AdminCard title="Acceso restringido">
          <Text style={styles.empty}>
            El Dashboard de Compras está disponible únicamente para el perfil Administrador.
          </Text>
          <AdminButton
            label="Volver a pedidos"
            variant="secondary"
            onPress={() => router.replace('/(admin)/compras/pedidos' as any)}
          />
        </AdminCard>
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
  if (supplierId) {
    activeFilters.push({
      key: 'proveedor',
      label: 'Proveedor',
      value: supplierOptions.find(item => item.value === supplierId)?.label ?? supplierId,
      onClear: () => setSupplierId(''),
    });
  }

  const topSupplier = report.bySupplier[0];
  const topState = report.byState[0];
  const topOrder = report.records[0];
  const supplierShare =
    topSupplier && report.total > 0
      ? Math.round((topSupplier.value / report.total) * 100)
      : 0;

  const summaryItems: SummaryItem[] = [];
  if (topSupplier) {
    summaryItems.push({
      icon: 'business-outline',
      tone: 'active',
      title: `Proveedor principal: ${topSupplier.label}`,
      detail: `S/ ${topSupplier.value.toFixed(2)} · ${supplierShare}% del total comprado.`,
    });
  }
  if (topState) {
    summaryItems.push({
      icon: 'git-branch-outline',
      tone: 'info',
      title: `Estado más frecuente: ${topState.label}`,
      detail: `${topState.value} órdenes registradas en este estado.`,
    });
  }
  if (topOrder) {
    summaryItems.push({
      icon: 'document-text-outline',
      tone: 'warning',
      title: `Orden de mayor importe: ${topOrder.numero}`,
      detail: `${topOrder.proveedor} · S/ ${topOrder.total.toFixed(2)}.`,
    });
  }

  return (
    <AdminPage
      active="Compras"
      title="Dashboard de Compras"
      subtitle={
        report.valid
          ? `Periodo ${from} – ${to} · ${user?.name ?? 'el negocio'}.`
          : 'Decisiones de reposición y proveedores.'
      }
      tabs={comprasTabs('dashboard', { isAdmin })}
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
              <Text style={styles.groupLabel}>Proveedor</Text>
              <View style={S.row}>
                <SelectField
                  label="Proveedor"
                  value={supplierId}
                  options={supplierOptions}
                  onChange={setSupplierId}
                  style={S.fieldWide}
                />
                <AdminButton
                  label="Limpiar"
                  variant="secondary"
                  icon="refresh-outline"
                  onPress={() => {
                    setFrom(currentRange.from);
                    setTo(currentRange.to);
                    setPeriodMode('Mensual');
                    setSupplierId('');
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
                ? 'No existen órdenes de compra para el periodo y filtros consultados.'
                : 'Corrige el rango de fechas para consultar el dashboard.'}
            </Text>
          </AdminCard>
        ) : null}

        <View style={S.kpiGrid}>
          <KpiCard
            label="Total comprado"
            value={`S/ ${report.total.toFixed(2)}`}
            icon="cash-outline"
            tone="warning"
            hint="Órdenes de compra del periodo"
          />
          <KpiCard
            label="Órdenes pendientes"
            value={String(report.pendingOrders)}
            icon="time-outline"
            tone="danger"
            hint="Órdenes en estado Emitida"
          />
          <KpiCard
            label="Facturas registradas"
            value={String(report.invoiceCount)}
            icon="document-text-outline"
            tone="info"
            hint="Comprobantes del periodo"
          />
          <KpiCard
            label="Importe facturado"
            value={`S/ ${report.invoiceTotal.toFixed(2)}`}
            icon="wallet-outline"
            tone="success"
            hint="Monto total facturado"
          />
        </View>

        {report.total > 0 && summaryItems.length > 0 ? (
          <SummaryCard title="Hallazgos del periodo" items={summaryItems} />
        ) : null}

        <AdminCard title={`Compras por periodo · ${periodMode}`}>
          {report.labels.length === 0 ? (
            <Text style={styles.empty}>Sin datos para graficar.</Text>
          ) : (
            <LineChart
              labels={report.labels}
              series={[{ name: 'Compras', color: ADMIN.warning, values: report.series }]}
              valueFormatter={value => `S/ ${Math.round(value)}`}
              height={260}
            />
          )}
        </AdminCard>

        <View style={[S.twoColumn, isDesktop && S.twoColumnDesktop]}>
          <View style={S.col60}>
            <AdminCard title="Compras por proveedor">
              {report.bySupplier.length === 0 ? (
                <Text style={styles.empty}>Sin compras por proveedor en el periodo.</Text>
              ) : (
                <BarChart
                  data={report.bySupplier}
                  color={ADMIN.warning}
                  orientation="horizontal"
                  valueFormatter={value => `S/ ${Math.round(value)}`}
                />
              )}
            </AdminCard>
          </View>
          <View style={S.col40}>
            <AdminCard title="Órdenes por estado">
              {report.byState.length === 0 ? (
                <Text style={styles.empty}>Sin órdenes en el periodo.</Text>
              ) : (
                <PieChart data={report.byState} centerLabel="órdenes" />
              )}
            </AdminCard>
          </View>
        </View>

        <AdminCard title="Órdenes con mayor importe">
          {report.records.length === 0 ? (
            <Text style={styles.empty}>Sin órdenes registradas en el periodo.</Text>
          ) : (
            <View style={styles.list}>
              {report.records.map((item, index) => (
                <View key={item.numero} style={styles.rowItem}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>{index + 1}</Text>
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName}>{item.numero}</Text>
                    <Text style={styles.rowMeta}>
                      {item.proveedor} · {item.fecha} · {item.estado}
                    </Text>
                  </View>
                  <Text style={styles.rowTotal}>S/ {item.total.toFixed(2)}</Text>
                </View>
              ))}
            </View>
          )}
        </AdminCard>

        <AdminCard title="Pedidos de compra recientes">
          {purchaseOrders.length === 0 ? (
            <Text style={styles.empty}>Sin pedidos de compra registrados.</Text>
          ) : (
            <View style={styles.list}>
              {purchaseOrders.slice(0, 6).map(item => (
                <View key={item.id} style={styles.rowItem}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName}>{item.numero}</Text>
                    <Text style={styles.rowMeta}>
                      {suppliers.find(supplier => supplier.id === item.id_proveedor)?.razon_social ??
                        'Proveedor'}{' '}
                      · {item.fecha}
                    </Text>
                  </View>
                  <Text style={styles.rowTotal}>S/ {item.total.toFixed(2)}</Text>
                </View>
              ))}
            </View>
          )}
        </AdminCard>
      </View>

      {isLoading ? <Text style={styles.loading}>Cargando compras…</Text> : null}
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
  list: {
    gap: 2,
  },
  rowItem: {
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
    backgroundColor: ADMIN.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    color: ADMIN.warning,
    fontSize: 11,
    fontWeight: FontWeight.bold,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  rowMeta: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
  },
  rowTotal: {
    color: ADMIN.heading,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
});
