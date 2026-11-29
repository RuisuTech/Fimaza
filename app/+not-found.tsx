import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '@/context/AuthContext';
import { ADMIN } from '@/constants/adminTheme';
import { Spacing, BorderRadius, FontSize, FontWeight, Shadows } from '@/constants/theme';

export default function NotFoundScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const home = user?.role === 'admin' ? '/(admin)' : '/(collaborator)';

  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="compass-outline" size={34} color={ADMIN.active} />
        </View>
        <Text style={styles.code}>404</Text>
        <Text style={styles.title}>Esta página no existe</Text>
        <Text style={styles.text}>
          La dirección que abriste no está disponible o fue movida. Vuelve al inicio para
          continuar.
        </Text>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.replace((user ? home : '/login') as any)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={user ? 'Ir al inicio' : 'Ir al inicio de sesión'}
        >
          <Text style={styles.primaryText}>{user ? 'Ir al inicio' : 'Iniciar sesión'}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace((user ? home : '/login') as any);
            }
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Text style={styles.secondaryText}>Volver</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: ADMIN.page,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: ADMIN.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: ADMIN.border,
    padding: Spacing.xxxl,
    alignItems: 'center',
    ...Shadows.lg,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: BorderRadius.full,
    backgroundColor: ADMIN.activeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  code: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    letterSpacing: 2,
  },
  title: {
    color: ADMIN.heading,
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  text: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  primaryButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: BorderRadius.sm,
    backgroundColor: ADMIN.active,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#ffffff',
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  secondaryButton: {
    width: '100%',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  secondaryText: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
});
