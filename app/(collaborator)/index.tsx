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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AdminTopNav from '@/components/AdminTopNav';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { useAuth } from '@/context/AuthContext';
import { MODULE_LABELS, MODULE_ROUTES, ModuleKey } from '@/lib/modules';
import { Spacing, BorderRadius, FontSize, FontWeight } from '@/constants/theme';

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

const ROLE_VIEWS: Record<
  string,
  { label: string; title: string; text: string; modules: string[] }
> = {
  vendedor: {
    label: 'Vendedor',
    title: 'Módulos de ventas',
    text: 'Como vendedor tendrás acceso a registrar ventas y consultar clientes y productos.',
    modules: ['Carrito de ventas', 'Clientes', 'Productos'],
  },
  almacenero: {
    label: 'Almacenero',
    title: 'Módulos de almacén',
    text: 'Como almacenero tendrás acceso a inventario, guías de entrada y guías de salida.',
    modules: ['Inventario', 'Guía de entrada', 'Guía de salida'],
  },
  jefe_ventas: {
    label: 'Jefe de Ventas',
    title: 'Módulos de ventas',
    text: 'Como Jefe de Ventas tendrás acceso a ventas, clientes, productos y reportes.',
    modules: ['Ventas', 'Clientes', 'Productos', 'Reportes'],
  },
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
    title: 'Módulos en preparación',
    text: 'Cuando estén listos verás aquí las opciones disponibles para tu rol.',
    modules: [],
  };

  const modules = (user?.modules ?? []).filter(
    (module): module is ModuleKey =>
      module === 'Ventas' || module === 'Compras' || module === 'Almacen',
  );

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
          <Text style={styles.subtitle}>
            Tu cuenta está activa. Estas son las opciones habilitadas para tu rol.
          </Text>

          <View style={styles.card}>
            <View style={styles.iconWrap}>
              <Ionicons name="construct-outline" size={28} color={PALETTE.active} />
            </View>
            <Text style={styles.cardTitle}>{roleView.title}</Text>
            <Text style={styles.cardText}>{roleView.text}</Text>

            {modules.length > 0 ? (
              <View style={styles.moduleList}>
                {modules.map(moduleKey => (
                  <TouchableOpacity
                    key={moduleKey}
                    style={styles.moduleItem}
                    onPress={() => router.push(MODULE_ROUTES[moduleKey] as any)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir módulo ${MODULE_LABELS[moduleKey]}`}
                  >
                    <Ionicons name="ellipse-outline" size={12} color={PALETTE.active} />
                    <Text style={styles.moduleText}>{MODULE_LABELS[moduleKey]}</Text>
                    <Ionicons name="chevron-forward" size={16} color={PALETTE.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={styles.cardText}>
                No tienes módulos asignados. Contacta al administrador.
              </Text>
            )}

            <View style={styles.roleBadge}>
              <Ionicons name="person-outline" size={14} color={PALETTE.active} />
              <Text style={styles.roleText}>{roleView.label}</Text>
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
    maxWidth: 720,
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
  card: {
    backgroundColor: PALETTE.card,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    padding: Spacing.xxl,
    ...CARD_SHADOW,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    backgroundColor: PALETTE.activeLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  cardTitle: {
    color: PALETTE.heading,
    fontSize: FontSize.xl,
    fontWeight: FontWeight.bold,
  },
  cardText: {
    color: PALETTE.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 21,
    marginTop: Spacing.sm,
    maxWidth: 520,
  },
  moduleList: {
    marginTop: Spacing.xl,
    gap: Spacing.sm,
  },
  moduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 8,
  },
  moduleText: {
    flex: 1,
    color: PALETTE.heading,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  moduleStatus: {
    color: PALETTE.textMuted,
    fontSize: FontSize.xs,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.xl,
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
});
