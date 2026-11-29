import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useAuth } from '@/context/AuthContext';
import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from '@/lib/password';
import {
  Spacing,
  BorderRadius,
  FontSize,
  FontWeight,
  Shadows,
  TouchTarget,
} from '@/constants/theme';
import { ADMIN } from '@/constants/adminTheme';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { user, mustChangePassword, changePassword, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (loading) return;
    setError('');

    if (!isStrongPassword(password)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(PASSWORD_POLICY_MESSAGE);
      return;
    }
    if (password !== confirm) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError('Las contraseñas no coinciden.');
      return;
    }

    setLoading(true);
    const result = await changePassword(password);
    setLoading(false);

    if (!result.success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(result.error ?? 'No se pudo cambiar la contraseña.');
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace(user?.role === 'admin' ? '/(admin)' : '/(collaborator)');
  };

  const handleLogout = async () => {
    await logout();
    router.dismissAll();
    router.replace('/login');
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(user?.role === 'admin' ? '/(admin)' : '/(collaborator)');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.logoBox}>
            <Text style={styles.logoLetter}>F</Text>
          </View>
          <Text style={styles.title}>Cambia tu contraseña</Text>
          <Text style={styles.subtitle}>
            {mustChangePassword
              ? 'Tu contraseña expiró por la política de seguridad. Define una nueva para continuar.'
              : 'Actualiza la contraseña de tu cuenta.'}
          </Text>

          {!mustChangePassword ? (
            <TouchableOpacity
              style={styles.backLink}
              onPress={handleBack}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Volver al inicio"
            >
              <Ionicons name="arrow-back" size={16} color={ADMIN.active} />
              <Text style={styles.backText}>Volver</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Nueva contraseña</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={[styles.input, styles.passwordInput]}
                value={password}
                onChangeText={setPassword}
                placeholder="Nueva contraseña"
                placeholderTextColor={ADMIN.textMuted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                underlineColorAndroid="transparent"
                selectionColor={ADMIN.active}
              />
              <TouchableOpacity
                style={styles.revealButton}
                onPress={() => setShowPassword(value => !value)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <Text style={styles.revealText}>{showPassword ? 'Ocultar' : 'Ver'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.helper}>
            Mínimo 8 caracteres, una mayúscula, un número y un carácter especial.
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>Confirmar contraseña</Text>
            <TextInput
              style={styles.input}
              value={confirm}
              onChangeText={setConfirm}
              placeholder="Repite la contraseña"
              placeholderTextColor={ADMIN.textMuted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              underlineColorAndroid="transparent"
              selectionColor={ADMIN.active}
            />
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.submit, loading && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Guardar nueva contraseña"
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.submitText}>Guardar contraseña</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleLogout}
            activeOpacity={0.8}
            style={styles.logoutButton}
            accessibilityRole="button"
            accessibilityLabel="Cerrar sesión"
          >
            <Text style={styles.logoutText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ADMIN.page,
  },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: ADMIN.card,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: ADMIN.border,
    padding: Spacing.xxxl,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 12px 32px rgba(15, 43, 78, 0.10)' }
      : Shadows.lg),
  },
  logoBox: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.sm,
    backgroundColor: ADMIN.active,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  logoLetter: {
    color: '#ffffff',
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.extrabold,
  },
  title: {
    color: ADMIN.heading,
    fontSize: FontSize.xxl,
    fontWeight: FontWeight.bold,
  },
  subtitle: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  field: {
    marginBottom: Spacing.lg,
  },
  backLink: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
    minHeight: 44,
  },
  backText: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  helper: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 17,
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
  },
  label: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.xs,
  },
  input: {
    height: TouchTarget.comfortable,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.md,
    color: ADMIN.text,
    backgroundColor: ADMIN.card,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  passwordInput: {
    flex: 1,
  },
  revealButton: {
    height: TouchTarget.comfortable,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ADMIN.card,
  },
  revealText: {
    color: ADMIN.text,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  error: {
    color: '#b91c1c',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    fontSize: FontSize.sm,
    marginBottom: Spacing.lg,
  },
  submit: {
    height: TouchTarget.comfortable,
    borderRadius: BorderRadius.sm,
    backgroundColor: ADMIN.active,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    color: '#ffffff',
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  logoutButton: {
    alignSelf: 'center',
    marginTop: Spacing.lg,
    paddingVertical: 6,
  },
  logoutText: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
});
