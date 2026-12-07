import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AdminTopNav from '@/components/AdminTopNav';
import { useAuth } from '@/context/AuthContext';
import { useClients } from '@/context/ClientsContext';
import { useProducts } from '@/context/ProductsContext';
import { useSales } from '@/context/SalesContext';
import { canAccessAdminSection } from '@/lib/modules';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { Spacing, BorderRadius, FontSize, FontWeight, TouchTarget } from '@/constants/theme';

const PALETTE = {
  page: ADMIN.page,
  card: ADMIN.card,
  cardBorder: ADMIN.border,
  cardHeader: ADMIN.cardHeader,
  cardHeaderText: ADMIN.cardHeaderText,
  cardNumber: ADMIN.textSoft,
  heading: ADMIN.heading,
  textMuted: ADMIN.textMuted,
  active: ADMIN.active,
  white: ADMIN.white,
};

const CARD_SHADOW = ADMIN_SHADOW;

interface ModuleDef {
  id: string;
  section: string;
  title: string;
  description: string;
  route: string;
}

const MODULES: ModuleDef[] = [
  {
    id: '01',
    section: 'usuarios',
    title: 'Usuarios',
    description: 'Quién entra al sistema y con qué rol.',
    route: '/(admin)/usuarios',
  },
  {
    id: '02',
    section: 'clientes',
    title: 'Clientes',
    description: 'Datos de tus compradores para la boleta.',
    route: '/(admin)/clientes',
  },
  {
    id: '03',
    section: 'productos',
    title: 'Productos',
    description: 'Modelos, tallas, precios y stock mínimo.',
    route: '/(admin)/productos',
  },
  {
    id: '04',
    section: 'proveedores',
    title: 'Proveedores',
    description: 'Directorio de proveedores de calzado.',
    route: '/(admin)/proveedores',
  },
  {
    id: '05',
    section: 'ventas',
    title: 'Ventas',
    description: 'Registra boletas y emite guías de salida.',
    route: '/(admin)/ventas/carrito',
  },
  {
    id: '06',
    section: 'compras',
    title: 'Compras',
    description: 'Cotizaciones, pedidos, órdenes y facturas.',
    route: '/(admin)/compras/pedidos',
  },
  {
    id: '07',
    section: 'almacen',
    title: 'Almacén',
    description: 'Inventario, guías de entrada y salida.',
    route: '/(admin)/almacen/inventario',
  },
  {
    id: '08',
    section: 'dashboards',
    title: 'Dashboards',
    description: 'Indicadores y gráficos de ventas, compras y almacén.',
    route: '/(admin)/dashboards',
  },
  {
    id: '09',
    section: 'reportes',
    title: 'Reportes',
    description: 'Reportes detallados de ventas, compras y almacén.',
    route: '/(admin)/reportes/ventas',
  },
  {
    id: '10',
    section: 'respaldos',
    title: 'Respaldos',
    description: 'Genera, valida y restaura copias de seguridad.',
    route: '/(admin)/respaldos',
  },
];

interface TaskDef {
  id: string;
  section: string;
  title: string;
  description: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const QUICK_TASKS: TaskDef[] = [
  {
    id: 'registrar-venta',
    section: 'ventas',
    title: 'Registrar venta',
    description: 'Cobra una boleta y emite la guía de salida.',
    route: '/(admin)/ventas/carrito',
    icon: 'cart-outline',
  },
  {
    id: 'registrar-compra',
    section: 'compras',
    title: 'Registrar compra',
    description: 'Crea pedidos y órdenes para tus proveedores.',
    route: '/(admin)/compras/pedidos',
    icon: 'bag-check-outline',
  },
  {
    id: 'ver-inventario',
    section: 'almacen',
    title: 'Ver inventario',
    description: 'Revisa stock, movimientos y faltantes.',
    route: '/(admin)/almacen/inventario',
    icon: 'cube-outline',
  },
  {
    id: 'ver-reportes',
    section: 'reportes',
    title: 'Ver reportes',
    description: 'Consulta el desempeño de ventas, compras y almacén.',
    route: '/(admin)/reportes/ventas',
    icon: 'document-text-outline',
  },
  {
    id: 'ver-dashboards',
    section: 'dashboards',
    title: 'Ver dashboards',
    description: 'Indicadores y gráficos del negocio en un vistazo.',
    route: '/(admin)/dashboards',
    icon: 'stats-chart-outline',
  },
  {
    id: 'respaldos',
    section: 'respaldos',
    title: 'Respaldos',
    description: 'Genera y restaura copias de seguridad.',
    route: '/(admin)/respaldos',
    icon: 'cloud-upload-outline',
  },
];

interface QuickActionProps {
  task: TaskDef;
  compact: boolean;
  onOpen: (route: string) => void;
}

function QuickAction({ task, compact, onOpen }: QuickActionProps) {
  return (
    <TouchableOpacity
      style={[styles.quickCard, compact && styles.quickCardCompact]}
      onPress={() => onOpen(task.route)}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`${task.title}. ${task.description}`}
      hitSlop={4}
    >
      <View style={styles.quickIcon}>
        <Ionicons name={task.icon} size={20} color={PALETTE.active} />
      </View>
      <View style={styles.quickBody}>
        <Text style={styles.quickTitle}>{task.title}</Text>
        <Text style={styles.quickDescription}>{task.description}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={PALETTE.textMuted} />
    </TouchableOpacity>
  );
}

interface ModuleCardProps {
  module: ModuleDef;
  onOpen: (module: ModuleDef) => void;
}

function ModuleCard({ module, onOpen }: ModuleCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardSection}>{module.section.toUpperCase()}</Text>
        <Text style={styles.cardNumber}>{module.id}</Text>
      </View>
      <View style={styles.cardBody}>
        <View>
          <Text style={styles.cardTitle}>{module.title}</Text>
          <Text style={styles.cardDescription}>{module.description}</Text>
        </View>
        <TouchableOpacity
          style={styles.cardButton}
          onPress={() => onOpen(module)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Abrir ${module.title}`}
          hitSlop={6}
        >
          <Text style={styles.cardButtonText}>Abrir</Text>
          <Ionicons name="arrow-forward" size={15} color={PALETTE.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

interface OverviewCardProps {
  loading: boolean;
  products: number;
  stock: number;
  lowStock: number;
  clients: number;
  salesToday: number;
  salesAmount: number;
}

function OverviewCard({
  loading,
  products,
  stock,
  lowStock,
  clients,
  salesToday,
  salesAmount,
}: OverviewCardProps) {
  const value = (amount: number | string) => (loading ? '…' : String(amount));

  return (
    <View style={styles.overview}>
      <View style={styles.overviewHeader}>
        <Ionicons name="pulse-outline" size={18} color={PALETTE.active} />
        <Text style={styles.overviewTitle}>Resumen operativo</Text>
      </View>

      <View style={styles.overviewRow}>
        <Text style={styles.overviewLabel}>Pares en stock</Text>
        <Text style={styles.overviewValue}>{value(stock)}</Text>
      </View>
      <View style={styles.overviewRow}>
        <Text style={styles.overviewLabel}>Productos</Text>
        <Text style={styles.overviewValue}>{value(products)}</Text>
      </View>
      <View style={styles.overviewRow}>
        <Text style={styles.overviewLabel}>Clientes activos</Text>
        <Text style={styles.overviewValue}>{value(clients)}</Text>
      </View>
      <View style={styles.overviewRow}>
        <Text style={styles.overviewLabel}>Ventas de hoy</Text>
        <Text style={styles.overviewValue}>{value(salesToday)}</Text>
      </View>
      <View style={styles.overviewRow}>
        <Text style={styles.overviewLabel}>Monto de hoy</Text>
        <Text style={styles.overviewValue}>
          {loading ? '…' : `S/ ${salesAmount.toFixed(2)}`}
        </Text>
      </View>

      <View style={styles.overviewDivider} />
      <View style={styles.overviewAlert}>
        <Ionicons
          name={lowStock > 0 ? 'alert-circle-outline' : 'checkmark-circle-outline'}
          size={16}
          color={lowStock > 0 ? '#b45309' : ADMIN.success}
        />
        <Text
          style={[
            styles.overviewAlertText,
            lowStock > 0 ? styles.overviewAlertTextWarning : styles.overviewAlertTextOk,
          ]}
        >
          {loading
            ? 'Calculando stock…'
            : lowStock > 0
              ? `${lowStock} producto${lowStock === 1 ? '' : 's'} con stock bajo`
              : 'Stock dentro del mínimo'}
        </Text>
      </View>
    </View>
  );
}

export default function AdminDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { inventory, products, isLoading: productsLoading } = useProducts();
  const { sales, isLoading: salesLoading } = useSales();
  const { clients, isLoading: clientsLoading } = useClients();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isMobile = width < 700;

  const loading = productsLoading || salesLoading || clientsLoading;
  const lowStockCount = loading
    ? 0
    : inventory.filter(item => item.stock_actual <= item.stock_minimo).length;
  const totalStock = inventory.reduce((sum, item) => sum + item.stock_actual, 0);
  const todayKey = new Date().toDateString();
  const salesToday = sales.filter(sale => new Date(sale.fecha).toDateString() === todayKey);
  const salesAmount = salesToday.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);
  const activeClients = clients.filter(client => client.estado).length;

  const modules = user?.modules ?? [];
  const isAdmin = user?.role === 'admin';
  const hasDashboard = isAdmin || modules.includes('Ventas') || modules.includes('Almacen');
  const reportsRoute =
    isAdmin || modules.includes('Ventas')
      ? '/(admin)/reportes/ventas'
      : modules.includes('Almacen')
        ? '/(admin)/reportes/almacen'
        : '/(admin)/reportes/compras';

  const visibleModules = MODULES.filter(module => {
    if (module.section === 'dashboards' && !hasDashboard) return false;
    return canAccessAdminSection(user?.role, user?.modules, module.section);
  }).map(module =>
    module.section === 'reportes' ? { ...module, route: reportsRoute } : module,
  );

  const visibleTasks = QUICK_TASKS.filter(task => {
    if (task.id === 'ver-dashboards' && !hasDashboard) return false;
    return canAccessAdminSection(user?.role, user?.modules, task.section);
  }).map(task =>
    task.id === 'ver-reportes' ? { ...task, route: reportsRoute } : task,
  );

  const handleOpen = (route: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(route as any);
  };

  return (
    <View style={styles.page}>
      <AdminTopNav active="Inicio" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isMobile && styles.scrollContentMobile,
          { paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, isMobile && styles.titleMobile]}>
            Panel principal
          </Text>
          <Text style={styles.subtitle}>
            Empieza por una tarea rápida o explora todos los módulos. Verás solo lo que tu rol
            permite.
          </Text>

          {!loading && lowStockCount > 0 ? (
            <TouchableOpacity
              style={styles.stockAlert}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/(admin)/almacen/faltantes' as any);
              }}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Abrir productos con stock bajo"
            >
              <View style={styles.stockAlertIcon}>
                <Ionicons name="alert-circle-outline" size={20} color="#b45309" />
              </View>
              <View style={styles.stockAlertBody}>
                <Text style={styles.stockAlertTitle}>Alerta de reabastecimiento</Text>
                <Text style={styles.stockAlertText}>
                  {lowStockCount} producto{lowStockCount === 1 ? '' : 's'} llegaron al stock
                  mínimo. Genera un pedido de faltantes.
                </Text>
              </View>
              <Text style={styles.stockAlertAction}>Ver</Text>
            </TouchableOpacity>
          ) : null}

          {visibleTasks.length > 0 ? (
            <View style={styles.quickSection}>
              <View style={styles.quickHeader}>
                <Ionicons name="sparkles-outline" size={18} color={PALETTE.active} />
                <Text style={styles.quickHeading}>¿Qué quieres hacer?</Text>
              </View>
              <Text style={styles.quickSubtitle}>
                Accesos directos a las tareas más frecuentes.
              </Text>
              <View style={styles.quickGrid}>
                {visibleTasks.map(task => (
                  <QuickAction
                    key={task.id}
                    task={task}
                    compact={isMobile}
                    onOpen={handleOpen}
                  />
                ))}
              </View>
            </View>
          ) : null}

          <View style={[styles.mainLayout, isDesktop && styles.mainLayoutDesktop]}>
            <View style={[styles.modulesColumn, isDesktop && styles.modulesColumnDesktop]}>
              <Text style={styles.sectionTitle}>Todos los módulos</Text>
              <View style={styles.cardsRow}>
                {visibleModules.map(module => (
                  <ModuleCard
                    key={module.id}
                    module={module}
                    onOpen={item => handleOpen(item.route)}
                  />
                ))}
              </View>
            </View>

            <View style={[styles.overviewColumn, isDesktop && styles.overviewColumnDesktop]}>
              <OverviewCard
                loading={loading}
                products={products.length}
                stock={totalStock}
                lowStock={lowStockCount}
                clients={activeClients}
                salesToday={salesToday.length}
                salesAmount={salesAmount}
              />
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: PALETTE.page,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 32,
    paddingVertical: 36,
    alignItems: 'center',
  },
  scrollContentMobile: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xxl,
  },
  content: {
    width: '100%',
    maxWidth: 1200,
  },
  title: {
    color: PALETTE.heading,
    fontSize: 34,
    lineHeight: 42,
    fontWeight: FontWeight.extrabold,
    letterSpacing: -0.5,
  },
  titleMobile: {
    fontSize: 27,
    lineHeight: 33,
  },
  subtitle: {
    color: PALETTE.textMuted,
    fontSize: FontSize.md,
    lineHeight: 22,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  quickSection: {
    marginBottom: Spacing.xl,
  },
  quickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickHeading: {
    color: PALETTE.heading,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  quickSubtitle: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  quickCard: {
    flexGrow: 1,
    flexBasis: 260,
    minWidth: 240,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: PALETTE.card,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    minHeight: 76,
    ...CARD_SHADOW,
  },
  quickCardCompact: {
    flexBasis: '100%',
    minWidth: 0,
    flexGrow: 0,
  },
  quickIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    backgroundColor: ADMIN.activeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickBody: {
    flex: 1,
    minWidth: 0,
  },
  quickTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  quickDescription: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 19,
    marginTop: 2,
  },
  sectionTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.md,
  },
  stockAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  stockAlertIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.full,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockAlertBody: {
    flex: 1,
    minWidth: 0,
  },
  stockAlertTitle: {
    color: '#92400E',
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  stockAlertText: {
    color: '#a16207',
    fontSize: FontSize.sm,
    lineHeight: 19,
    marginTop: 2,
  },
  stockAlertAction: {
    color: '#92400E',
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  mainLayout: {
    flexDirection: 'column',
    gap: Spacing.xl,
  },
  mainLayoutDesktop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  modulesColumn: {
    width: '100%',
  },
  modulesColumnDesktop: {
    flex: 1,
    width: 'auto',
    minWidth: 0,
  },
  overviewColumn: {
    width: '100%',
  },
  overviewColumnDesktop: {
    width: 320,
    flexGrow: 0,
    flexShrink: 0,
  },
  cardsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: Spacing.lg,
  },
  card: {
    flexGrow: 1,
    flexBasis: 250,
    minWidth: 230,
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    ...CARD_SHADOW,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: PALETTE.cardHeader,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopLeftRadius: BorderRadius.md - 1,
    borderTopRightRadius: BorderRadius.md - 1,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
    gap: Spacing.sm,
  },
  cardSection: {
    color: PALETTE.cardHeaderText,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.6,
    flexShrink: 1,
  },
  cardNumber: {
    color: PALETTE.cardNumber,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
  },
  cardBody: {
    flex: 1,
    justifyContent: 'space-between',
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  cardTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
    marginBottom: 6,
  },
  cardDescription: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  cardButton: {
    alignSelf: 'flex-start',
    minHeight: TouchTarget.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
    backgroundColor: PALETTE.active,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    cursor: 'pointer',
  },
  cardButtonText: {
    color: PALETTE.white,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  overview: {
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    padding: Spacing.xl,
    ...CARD_SHADOW,
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  overviewTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  overviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
  },
  overviewLabel: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
  },
  overviewValue: {
    color: PALETTE.heading,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  overviewDivider: {
    height: Spacing.sm,
  },
  overviewAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: Spacing.sm,
  },
  overviewAlertText: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  overviewAlertTextWarning: {
    color: '#b45309',
  },
  overviewAlertTextOk: {
    color: ADMIN.success,
  },
});
