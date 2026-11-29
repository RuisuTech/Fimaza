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

const ROLE_VIEWS: Record<string, { label: string; title: string; text: string }> = {
  vendedor: {
    label: 'Vendedor',
    title: 'Módulos de ventas',
    text: 'Registra ventas y consulta la información de clientes y productos.',
  },
  almacenero: {
    label: 'Almacenero',
    title: 'Módulos de almacén',
    text: 'Gestiona el inventario, las guías de entrada y las guías de salida.',
  },
  jefe_ventas: {
    label: 'Jefe de Ventas',
    title: 'Módulos de ventas',
    text: 'Supervisa ventas, clientes, productos y reportes del equipo.',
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
    title: 'Tu espacio de trabajo',
    text: 'Estos son los módulos habilitados para tu cuenta.',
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
              <Ionicons name="grid-outline" size={28} color={PALETTE.active} />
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
                    <View style={styles.moduleIcon}>
                      <Ionicons name="briefcase-outline" size={16} color={PALETTE.active} />
                    </View>
                    <Text style={styles.moduleText}>{MODULE_LABELS[moduleKey]}</Text>
                    <Ionicons name="chevron-forward" size={18} color={PALETTE.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.emptyModules}>
                <Ionicons name="lock-closed-outline" size={18} color={PALETTE.textMuted} />
                <Text style={[styles.cardText, styles.emptyModulesText]}>
                  Aún no tienes módulos asignados. Contacta al administrador para habilitar
                  Ventas, Compras o Almacén.
                </Text>
              </View>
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
    minHeight: 48,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    borderRadius: BorderRadius.sm,
  },
  moduleIcon: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: PALETTE.activeLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleText: {
    flex: 1,
    color: PALETTE.heading,
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
  },
  emptyModules: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  emptyModulesText: {
    flex: 1,
    marginTop: 0,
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
