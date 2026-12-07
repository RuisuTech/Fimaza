import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AdminTopNav from '@/components/AdminTopNav';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { useAuth } from '@/context/AuthContext';
import { MODULE_LABELS, MODULE_ROUTES, ModuleKey } from '@/lib/modules';
import {
  Spacing,
  BorderRadius,
  FontSize,
  FontWeight,
  TouchTarget,
} from '@/constants/theme';

const PALETTE = {
  page: ADMIN.page,
  card: ADMIN.card,
  cardBorder: ADMIN.border,
  heading: ADMIN.heading,
  textMuted: ADMIN.textMuted,
  active: ADMIN.active,
  activeLight: ADMIN.activeSoft,
};

const CARD_SHADOW = ADMIN_SHADOW;

const ROLE_VIEWS: Record<string, { label: string; text: string }> = {
  vendedor: {
    label: 'Vendedor',
    text: 'Registra ventas y consulta la información de clientes y productos.',
  },
  almacenero: {
    label: 'Almacenero',
    text: 'Gestiona el inventario, las guías de entrada y las guías de salida.',
  },
  jefe_ventas: {
    label: 'Jefe de Ventas',
    text: 'Supervisa ventas, clientes, productos y reportes del equipo.',
  },
};

interface ModuleCardDef {
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const MODULE_CARDS: Record<ModuleKey, ModuleCardDef> = {
  Ventas: {
    description: 'Registra boletas, consulta clientes y emite guías de salida.',
    icon: 'cart-outline',
  },
  Compras: {
    description: 'Gestiona pedidos, cotizaciones y órdenes de compra.',
    icon: 'bag-outline',
  },
  Almacen: {
    description: 'Controla el inventario, las entradas y los faltantes.',
    icon: 'cube-outline',
  },
};

interface StepDef {
  title: string;
  text: string;
  module: ModuleKey;
  icon: keyof typeof Ionicons.glyphMap;
}

const ROLE_STEPS: Record<string, StepDef[]> = {
  vendedor: [
    {
      title: 'Registra tu primera venta',
      text: 'Abre el carrito, elige los productos y cobra la boleta.',
      module: 'Ventas',
      icon: 'cart-outline',
    },
    {
      title: 'Revisa clientes y productos',
      text: 'Confirma que los datos estén actualizados antes de vender.',
      module: 'Ventas',
      icon: 'people-outline',
    },
    {
      title: 'Entrega la guía de salida',
      text: 'Emítela para que almacén despache el pedido a tiempo.',
      module: 'Ventas',
      icon: 'exit-outline',
    },
  ],
  almacenero: [
    {
      title: 'Revisa el inventario actual',
      text: 'Confirma existencias y detecta productos bajo el mínimo.',
      module: 'Almacen',
      icon: 'cube-outline',
    },
    {
      title: 'Registra entradas y salidas',
      text: 'Usa las guías para mantener el stock siempre al día.',
      module: 'Almacen',
      icon: 'enter-outline',
    },
    {
      title: 'Atiende los faltantes',
      text: 'Genera el pedido de reposición cuando falte stock.',
      module: 'Almacen',
      icon: 'alert-circle-outline',
    },
  ],
  jefe_ventas: [
    {
      title: 'Revisa el desempeño del día',
      text: 'Consulta ventas y montos desde el dashboard de ventas.',
      module: 'Ventas',
      icon: 'stats-chart-outline',
    },
    {
      title: 'Supervisa clientes y productos',
      text: 'Mantén actualizados los catálogos que usa tu equipo.',
      module: 'Ventas',
      icon: 'people-outline',
    },
    {
      title: 'Analiza los reportes',
      text: 'Compara periodos y detecta oportunidades de mejora.',
      module: 'Ventas',
      icon: 'document-text-outline',
    },
  ],
};

export default function CollaboratorHome() {
  const { user } = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isMobile = width < 700;
  const firstName = user?.name?.split(' ')[0] || 'colaborador';
  const roleView = ROLE_VIEWS[user?.role ?? ''] ?? {
    label: 'Colaborador',
    text: 'Estos son los módulos habilitados para tu cuenta.',
  };

  const modules = (user?.modules ?? []).filter(
    (module): module is ModuleKey =>
      module === 'Ventas' || module === 'Compras' || module === 'Almacen',
  );

  const steps = (ROLE_STEPS[user?.role ?? ''] ?? []).filter(step =>
    modules.includes(step.module),
  );

  const openModule = (module: ModuleKey) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(MODULE_ROUTES[module] as any);
  };

  return (
    <View style={styles.page}>
      <AdminTopNav active="Inicio" hideLinks />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isMobile && styles.scrollContentMobile,
          { paddingBottom: insets.bottom + Spacing.xxxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <Text accessibilityRole="header" style={[styles.title, isMobile && styles.titleMobile]}>
            Hola, {firstName}
          </Text>
          <Text style={styles.subtitle}>{roleView.text}</Text>

          <View style={styles.roleBadge}>
            <Ionicons name="person-outline" size={14} color={PALETTE.active} />
            <Text style={styles.roleText}>{roleView.label}</Text>
          </View>

          <View style={styles.sectionHeader}>
            <Ionicons name="grid-outline" size={18} color={PALETTE.active} />
            <Text style={styles.sectionHeading}>Tus módulos</Text>
          </View>
          <Text style={styles.sectionSubtitle}>
            Abre el módulo que necesites. Solo verás las opciones de tu rol.
          </Text>

          {modules.length > 0 ? (
            <View style={styles.moduleGrid}>
              {modules.map(moduleKey => {
                const meta = MODULE_CARDS[moduleKey];
                return (
                  <TouchableOpacity
                    key={moduleKey}
                    style={[styles.moduleCard, isMobile && styles.moduleCardCompact]}
                    onPress={() => openModule(moduleKey)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir módulo ${MODULE_LABELS[moduleKey]}`}
                  >
                    <View style={styles.moduleCardTop}>
                      <View style={styles.moduleIcon}>
                        <Ionicons name={meta.icon} size={22} color={PALETTE.active} />
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={PALETTE.textMuted}
                      />
                    </View>
                    <Text style={styles.moduleTitle}>{MODULE_LABELS[moduleKey]}</Text>
                    <Text style={styles.moduleDescription}>{meta.description}</Text>
                    <View style={styles.moduleAction}>
                      <Text style={styles.moduleActionText}>Abrir</Text>
                      <Ionicons name="arrow-forward" size={15} color={ADMIN.white} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="lock-closed-outline" size={20} color={PALETTE.textMuted} />
              <Text style={styles.emptyText}>
                Aún no tienes módulos asignados. Contacta al administrador para habilitar
                Ventas, Compras o Almacén.
              </Text>
            </View>
          )}

          {steps.length > 0 ? (
            <View style={styles.stepsCard}>
              <View style={styles.stepsHeader}>
                <Ionicons name="rocket-outline" size={18} color={PALETTE.active} />
                <Text style={styles.stepsTitle}>Primeros pasos</Text>
              </View>
              <Text style={styles.stepsSubtitle}>
                Sigue estas acciones para empezar con buen pie.
              </Text>
              {steps.map((step, index) => (
                <View key={step.title} style={styles.stepRow}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>{index + 1}</Text>
                  </View>
                  <View style={styles.stepBody}>
                    <View style={styles.stepTitleRow}>
                      <Text style={styles.stepTitle}>{step.title}</Text>
                      {index === 0 ? (
                        <View style={styles.stepTag}>
                          <Text style={styles.stepTagText}>Empieza aquí</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.stepText}>{step.text}</Text>
                  </View>
                  <Ionicons name={step.icon} size={18} color={PALETTE.active} />
                </View>
              ))}
            </View>
          ) : null}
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
    maxWidth: 1000,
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
  },
  roleBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
    marginBottom: Spacing.xl,
    borderRadius: BorderRadius.full,
    backgroundColor: PALETTE.activeLight,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roleText: {
    color: PALETTE.active,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sectionHeading: {
    color: PALETTE.heading,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  sectionSubtitle: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  moduleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.lg,
  },
  moduleCard: {
    flexGrow: 1,
    flexBasis: 280,
    minWidth: 240,
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    padding: Spacing.xl,
    gap: Spacing.sm,
    ...CARD_SHADOW,
  },
  moduleCardCompact: {
    flexBasis: '100%',
    minWidth: 0,
    flexGrow: 0,
  },
  moduleCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xs,
  },
  moduleIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: PALETTE.activeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
  },
  moduleDescription: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    flexGrow: 1,
  },
  moduleAction: {
    alignSelf: 'flex-start',
    minHeight: TouchTarget.minimum,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: PALETTE.active,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: Spacing.xs,
  },
  moduleActionText: {
    color: ADMIN.white,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    padding: Spacing.xl,
    ...CARD_SHADOW,
  },
  emptyText: {
    flex: 1,
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 21,
  },
  stepsCard: {
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    padding: Spacing.xl,
    marginTop: Spacing.xl,
    ...CARD_SHADOW,
  },
  stepsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepsTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
  },
  stepsSubtitle: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: Spacing.lg,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: ADMIN.rowBorder,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.full,
    backgroundColor: PALETTE.activeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    color: PALETTE.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  stepBody: {
    flex: 1,
    minWidth: 0,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  stepTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  stepTag: {
    borderRadius: BorderRadius.full,
    backgroundColor: PALETTE.activeLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  stepTagText: {
    color: PALETTE.active,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.3,
  },
  stepText: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginTop: 2,
  },
});
