import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AdminPage from '@/components/admin/AdminPage';
import AdminCard from '@/components/admin/AdminCard';
import KpiCard from '@/components/dashboards/KpiCard';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { adminScreenStyles as A } from '@/constants/adminStyles';
import { BorderRadius, FontSize, FontWeight, Spacing } from '@/constants/theme';
import { useAdminLayout } from '@/hooks/useAdminLayout';
import { useAuth } from '@/context/AuthContext';
import { canAccessReport, DASHBOARD_ROUTES } from '@/lib/modules';

interface DashboardDef {
  key: 'ventas' | 'almacen' | 'compras';
  module: 'Ventas' | 'Almacen' | 'Compras';
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  adminOnly?: boolean;
}

const DASHBOARDS: DashboardDef[] = [
  {
    key: 'ventas',
    module: 'Ventas',
    title: 'Dashboard de Ventas',
    description: 'Ingresos, unidades vendidas, ticket promedio y comportamiento por periodo.',
    icon: 'trending-up-outline',
    accent: ADMIN.active,
  },
  {
    key: 'almacen',
    module: 'Almacen',
    title: 'Dashboard de Almacén',
    description: 'Stock, ingresos, despachos, productos críticos y movimientos por periodo.',
    icon: 'cube-outline',
    accent: ADMIN.success,
  },
  {
    key: 'compras',
    module: 'Compras',
    title: 'Dashboard de Compras',
    description: 'Total comprado, órdenes pendientes, facturas y compras por proveedor.',
    icon: 'cart-outline',
    accent: ADMIN.warning,
    adminOnly: true,
  },
];

export default function DashboardsScreen() {
  const router = useRouter();
  const { user, isAdmin } = useAuth();
  const { isDesktop } = useAdminLayout();

  const dashboards = DASHBOARDS.filter(item => {
    if (item.adminOnly) return isAdmin;
    if (isAdmin) return true;
    return user?.modules?.includes(item.module) ?? false;
  });

  const reports = [
    { key: 'ventas' as const, label: 'Reporte de Ventas', route: '/(admin)/reportes/ventas' },
    { key: 'almacen' as const, label: 'Reporte de Almacén', route: '/(admin)/reportes/almacen' },
    { key: 'compras' as const, label: 'Reporte de Compras', route: '/(admin)/reportes/compras' },
  ].filter(item => canAccessReport(item.key, user?.role, user?.modules));

  return (
    <AdminPage
      active="Dashboards"
      title="Dashboards"
      subtitle="Indicadores y gráficos para tomar decisiones por módulo."
    >
      <View style={A.stack}>
        <View style={A.kpiGrid}>
          <KpiCard
            label="Dashboards disponibles"
            value={String(dashboards.length)}
            icon="grid-outline"
            tone="active"
            hint="Accesos según tus permisos"
          />
          <KpiCard
            label="Reportes disponibles"
            value={String(reports.length)}
            icon="documents-outline"
            tone="info"
            hint="Exporta el detalle por módulo"
          />
        </View>

        <View style={S.section}>
          <Text style={S.sectionTitle}>Dashboards por módulo</Text>
          <View style={[S.grid, isDesktop && S.gridDesktop]}>
            {dashboards.map(item => (
              <TouchableOpacity
                key={item.key}
                style={[S.card, { borderTopColor: item.accent }]}
                activeOpacity={0.86}
                onPress={() => router.push(DASHBOARD_ROUTES[item.module] as any)}
                accessibilityRole="button"
                accessibilityLabel={`Abrir ${item.title}`}
              >
                <View style={S.cardTop}>
                  <View style={[S.iconBox, { backgroundColor: `${item.accent}18` }]}>
                    <Ionicons name={item.icon} size={24} color={item.accent} />
                  </View>
                  {item.adminOnly ? (
                    <View style={[S.badge, { backgroundColor: `${item.accent}18` }]}>
                      <Ionicons name="shield-checkmark-outline" size={12} color={item.accent} />
                      <Text style={[S.badgeText, { color: item.accent }]}>Solo admin</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={S.cardTitle}>{item.title}</Text>
                <Text style={S.cardText}>{item.description}</Text>
                <View style={S.cardAction}>
                  <Text style={[S.cardActionText, { color: item.accent }]}>
                    Abrir dashboard
                  </Text>
                  <Ionicons name="arrow-forward" size={15} color={item.accent} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
          {dashboards.length === 0 ? (
            <AdminCard>
              <Text style={S.empty}>
                No tienes módulos habilitados para visualizar dashboards.
              </Text>
            </AdminCard>
          ) : null}
        </View>

        <AdminCard title="Reportes disponibles">
          <View style={S.reportList}>
            {reports.map(item => (
              <TouchableOpacity
                key={item.key}
                style={S.reportRow}
                onPress={() => router.push(item.route as any)}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <View style={S.reportIcon}>
                  <Ionicons name="document-text-outline" size={17} color={ADMIN.active} />
                </View>
                <Text style={S.reportLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={16} color={ADMIN.textMuted} />
              </TouchableOpacity>
            ))}
            {reports.length === 0 ? (
              <Text style={S.empty}>No tienes módulos habilitados para reportes.</Text>
            ) : null}
          </View>
        </AdminCard>
      </View>
    </AdminPage>
  );
}

const S = StyleSheet.create({
  section: {
    gap: Spacing.md,
  },
  sectionTitle: {
    color: ADMIN.cardHeaderText,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  grid: {
    flexDirection: 'column',
    gap: Spacing.lg,
  },
  gridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  card: {
    flexGrow: 1,
    flexBasis: 280,
    minWidth: 240,
    backgroundColor: ADMIN.card,
    borderWidth: 1,
    borderTopWidth: 4,
    borderColor: ADMIN.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.xl,
    gap: Spacing.sm,
    ...ADMIN_SHADOW,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },
  cardTitle: {
    color: ADMIN.heading,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  cardText: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    flexGrow: 1,
  },
  cardAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
  cardActionText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  reportList: {
    gap: 4,
  },
  reportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
  },
  reportIcon: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: ADMIN.activeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportLabel: {
    flex: 1,
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  empty: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    paddingVertical: 16,
  },
});
