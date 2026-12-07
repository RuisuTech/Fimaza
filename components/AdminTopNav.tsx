import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/AuthContext';
import AlertModal from '@/components/AlertModal';
import { Spacing, BorderRadius, FontSize, FontWeight } from '@/constants/theme';

export type AdminNavKey =
  | 'Inicio'
  | 'Gestión'
  | 'Dashboards'
  | 'Ventas'
  | 'Compras'
  | 'Almacén'
  | 'Reportes'
  | 'Respaldos';

const PALETTE = {
  panel: '#0B2545',
  active: '#255bb3',
  logo: '#3b82f6',
  white: '#ffffff',
  navText: 'rgba(255, 255, 255, 0.78)',
};

interface AdminTopNavProps {
  active: AdminNavKey;
  hideLinks?: boolean;
}

export default function AdminTopNav({ active, hideLinks = false }: AdminTopNavProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isMobile = width < 900;
  const isCompact = width < 420;
  const navScrollRef = useRef<ScrollView>(null);
  const navPositions = useRef<Record<string, { x: number; width: number }>>({});
  const [confirmLogout, setConfirmLogout] = useState(false);

  useEffect(() => {
    const position = navPositions.current[active];
    if (!position) return;
    navScrollRef.current?.scrollTo({
      x: Math.max(0, position.x - 16),
      animated: true,
    });
  }, [active]);

  const roleLabel =
    user?.role === 'admin'
      ? 'Administrador'
      : user?.role === 'almacenero'
        ? 'Almacenero'
        : user?.role === 'jefe_ventas'
          ? 'Jefe de Ventas'
          : 'Colaborador';

  const modules = user?.modules ?? [];
  const isAdmin = user?.role === 'admin';
  const hasDashboard =
    isAdmin || modules.includes('Ventas') || modules.includes('Almacen');
  const gestionRoute = isAdmin
    ? '/(admin)/usuarios'
    : modules.includes('Ventas')
      ? '/(admin)/clientes'
      : modules.includes('Compras')
        ? '/(admin)/proveedores'
        : '/(admin)/productos';

  const reportsRoute = isAdmin || modules.includes('Ventas')
    ? '/(admin)/reportes/ventas'
    : modules.includes('Almacen')
      ? '/(admin)/reportes/almacen'
      : '/(admin)/reportes/compras';

  const navItems: {
    label: AdminNavKey;
    route: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      label: 'Inicio',
      route: isAdmin ? '/(admin)' : '/(collaborator)',
      icon: 'home-outline',
    },
    ...(isAdmin || modules.length > 0
      ? [{ label: 'Gestión' as AdminNavKey, route: gestionRoute, icon: 'briefcase-outline' as const }]
      : []),
    ...(hasDashboard
      ? [
          {
            label: 'Dashboards' as AdminNavKey,
            route: '/(admin)/dashboards',
            icon: 'stats-chart-outline' as const,
          },
        ]
      : []),
    ...(isAdmin || modules.includes('Ventas')
      ? [{ label: 'Ventas' as AdminNavKey, route: '/(admin)/ventas/carrito', icon: 'cart-outline' as const }]
      : []),
    ...(isAdmin || modules.includes('Compras')
      ? [{ label: 'Compras' as AdminNavKey, route: '/(admin)/compras/pedidos', icon: 'bag-outline' as const }]
      : []),
    ...(isAdmin || modules.includes('Almacen')
      ? [{ label: 'Almacén' as AdminNavKey, route: '/(admin)/almacen/inventario', icon: 'cube-outline' as const }]
      : []),
    ...(isAdmin || modules.length > 0
      ? [{ label: 'Reportes' as AdminNavKey, route: reportsRoute, icon: 'document-text-outline' as const }]
      : []),
    ...(isAdmin
      ? [{ label: 'Respaldos' as AdminNavKey, route: '/(admin)/respaldos', icon: 'cloud-upload-outline' as const }]
      : []),
  ];

  const handleLogout = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setConfirmLogout(true);
  };

  const performLogout = async () => {
    setConfirmLogout(false);
    await logout();
    router.dismissAll();
    router.replace('/login');
  };

  const handleOpen = (route: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace(route as any);
  };

  const navLinks = navItems.map(link => {
    const isActive = link.label === active;
    return (
      <TouchableOpacity
        key={link.label}
        style={[styles.navLink, isActive && styles.navLinkActive]}
        onLayout={event => {
          navPositions.current[link.label] = {
            x: event.nativeEvent.layout.x,
            width: event.nativeEvent.layout.width,
          };
          if (isActive) {
            navScrollRef.current?.scrollTo({
              x: Math.max(0, event.nativeEvent.layout.x - 16),
              animated: false,
            });
          }
        }}
        onPress={() => {
          if (isActive) return;
          handleOpen(link.route);
        }}
        activeOpacity={0.8}
        accessibilityRole="link"
        accessibilityLabel={link.label}
        accessibilityState={{ selected: isActive }}
        hitSlop={6}
      >
        <View style={styles.navLinkInner}>
          <Ionicons
            name={link.icon}
            size={16}
            color={isActive ? PALETTE.white : PALETTE.navText}
          />
          <Text style={[styles.navLinkText, isActive && styles.navLinkTextActive]}>
            {link.label}
          </Text>
        </View>
      </TouchableOpacity>
    );
  });

  const homeRoute = isAdmin ? '/(admin)' : '/(collaborator)';

  const brand = (
    <TouchableOpacity
      style={styles.brandRow}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.replace(homeRoute as any);
      }}
      activeOpacity={0.8}
      accessibilityRole="link"
      accessibilityLabel="Ir al panel principal"
      hitSlop={6}
    >
      <View style={styles.logoBox}>
        <Text style={styles.logoLetter}>F</Text>
      </View>
      <Text style={styles.brandName}>FIMAZA</Text>
    </TouchableOpacity>
  );

  const rightActions = (
    <View style={styles.navRight}>
      {!isCompact && (
        <View style={styles.rolePill}>
          <Text style={styles.roleText}>{roleLabel}</Text>
        </View>
      )}
      <TouchableOpacity
        style={styles.iconButton}
        onPress={() => router.push('/change-password')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Cambiar contraseña"
      >
        <Ionicons name="key-outline" size={20} color={PALETTE.white} />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Cerrar sesión"
      >
        {isCompact ? (
          <Ionicons name="log-out-outline" size={20} color={PALETTE.white} />
        ) : (
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  return (
    <>
      <StatusBar style="light" />
      {isMobile ? (
        <View style={[styles.navbarMobile, { paddingTop: insets.top + 10 }]}>
          <View style={styles.navMobileTop}>
            {brand}
            {rightActions}
          </View>
          {!hideLinks && (
            <ScrollView
              ref={navScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.navLinksMobile}
            >
              {navLinks}
            </ScrollView>
          )}
        </View>
      ) : (
        <View style={[styles.navbar, { paddingTop: insets.top + 14 }]}>
          <View style={styles.navLeft}>
            {brand}
            {!hideLinks && <View style={styles.navLinks}>{navLinks}</View>}
          </View>
          {rightActions}
        </View>
      )}

      <AlertModal
        visible={confirmLogout}
        type="warning"
        title="Cerrar sesión"
        message="¿Deseas salir del sistema? Podrás volver a ingresar cuando quieras."
        showCancel
        confirmText="Cerrar sesión"
        onConfirm={performLogout}
        onClose={() => setConfirmLogout(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  navbar: {
    backgroundColor: PALETTE.panel,
    paddingHorizontal: 32,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.lg,
  },
  navbarMobile: {
    backgroundColor: PALETTE.panel,
  },
  navMobileTop: {
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    flexWrap: 'wrap',
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
    flexShrink: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flexShrink: 0,
    cursor: 'pointer',
  },
  logoBox: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.sm,
    backgroundColor: PALETTE.logo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoLetter: {
    color: PALETTE.white,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
  },
  brandName: {
    color: PALETTE.white,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.extrabold,
    letterSpacing: 0.5,
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  navLinksMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
  },
  navLink: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
    cursor: 'pointer',
  },
  navLinkActive: {
    backgroundColor: PALETTE.active,
  },
  navLinkInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navLinkText: {
    color: PALETTE.navText,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  navLinkTextActive: {
    color: PALETTE.white,
    fontWeight: FontWeight.semibold,
  },
  navRight: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.md,
    flexShrink: 0,
  },
  iconButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  logoutButton: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  rolePill: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  roleText: {
    color: PALETTE.white,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  logoutText: {
    color: PALETTE.white,
    fontSize: FontSize.sm,
    textDecorationLine: 'underline',
  },
});
