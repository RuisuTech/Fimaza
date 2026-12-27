import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGuest } from '@/context/GuestContext';
import { BorderRadius, FontSize, FontWeight, Spacing } from '@/constants/theme';

export default function GuestBanner() {
  const { resetGuestData, exitGuestMode } = useGuest();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompact = width < 720;
  const [busy, setBusy] = useState<'reset' | 'exit' | null>(null);

  const handleReset = async () => {
    if (busy) return;
    setBusy('reset');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await resetGuestData();
    } finally {
      setBusy(null);
    }
  };

  const handleExit = async () => {
    if (busy) return;
    setBusy('exit');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await exitGuestMode();
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.banner, { paddingTop: insets.top + 8 }]}>
      <View style={[styles.content, isCompact && styles.contentCompact]}>
        <View style={styles.messageRow}>
          <Ionicons name="information-circle-outline" size={16} color="#92400E" />
          <Text style={styles.message}>
            Sesión de invitado · Los cambios se guardan solo en este dispositivo.
          </Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleReset}
            disabled={busy !== null}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Reiniciar datos"
          >
            <Ionicons name="refresh-outline" size={14} color="#92400E" />
            <Text style={styles.actionText}>
              {busy === 'reset' ? 'Reiniciando…' : 'Reiniciar datos'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.exitButton]}
            onPress={handleExit}
            disabled={busy !== null}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Salir"
          >
            <Ionicons name="log-out-outline" size={14} color="#ffffff" />
            <Text style={[styles.actionText, styles.exitText]}>Salir</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#FFF7E6',
    borderBottomWidth: 1,
    borderBottomColor: '#F5C26B',
    paddingHorizontal: Spacing.md,
    paddingBottom: 8,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    flexWrap: 'wrap',
  },
  contentCompact: {
    alignItems: 'flex-start',
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 220,
  },
  message: {
    flex: 1,
    color: '#4A3B22',
    fontSize: FontSize.xs,
    fontWeight: FontWeight.medium,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#E7B65B',
    backgroundColor: '#ffffff',
    paddingHorizontal: 10,
    paddingVertical: 5,
    cursor: 'pointer',
  },
  actionText: {
    color: '#92400E',
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  exitButton: {
    backgroundColor: '#92400E',
    borderColor: '#92400E',
  },
  exitText: {
    color: '#ffffff',
  },
});
