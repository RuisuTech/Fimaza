import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ADMIN, ADMIN_SHADOW } from '@/constants/adminTheme';
import { BorderRadius, FontWeight, Spacing } from '@/constants/theme';

export type KpiTone = 'active' | 'success' | 'warning' | 'danger' | 'info';

const TONES: Record<KpiTone, { accent: string; soft: string }> = {
  active: { accent: ADMIN.active, soft: ADMIN.activeSoft },
  success: { accent: ADMIN.success, soft: ADMIN.successSoft },
  warning: { accent: ADMIN.warning, soft: ADMIN.warningSoft },
  danger: { accent: ADMIN.danger, soft: ADMIN.dangerSoft },
  info: { accent: ADMIN.info, soft: ADMIN.infoSoft },
};

interface KpiCardProps {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: KpiTone;
  hint?: string;
  badge?: string;
  style?: StyleProp<ViewStyle>;
}

export default function KpiCard({
  label,
  value,
  icon,
  tone = 'active',
  hint,
  badge,
  style,
}: KpiCardProps) {
  const palette = TONES[tone];

  return (
    <View style={[styles.card, { borderTopColor: palette.accent }, style]}>
      <View style={styles.top}>
        <View style={[styles.iconBox, { backgroundColor: palette.soft }]}>
          <Ionicons name={icon} size={18} color={palette.accent} />
        </View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: palette.soft }]}>
            <Text style={[styles.badgeText, { color: palette.accent }]} numberOfLines={1}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
      {hint ? (
        <Text style={styles.hint} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexBasis: 160,
    minWidth: 150,
    backgroundColor: ADMIN.card,
    borderWidth: 1,
    borderTopWidth: 3,
    borderColor: ADMIN.border,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    gap: 4,
    ...ADMIN_SHADOW,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginBottom: 6,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    borderRadius: BorderRadius.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    maxWidth: '62%',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },
  value: {
    color: ADMIN.heading,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: FontWeight.extrabold,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  label: {
    color: ADMIN.grayText,
    fontSize: 12,
    fontWeight: FontWeight.semibold,
  },
  hint: {
    color: ADMIN.textMuted,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
});
