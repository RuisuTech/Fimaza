import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AdminCard from '@/components/admin/AdminCard';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontSize, FontWeight, Spacing } from '@/constants/theme';
import type { KpiTone } from '@/components/dashboards/KpiCard';

const TONES: Record<KpiTone, { accent: string; soft: string }> = {
  active: { accent: ADMIN.active, soft: ADMIN.activeSoft },
  success: { accent: ADMIN.success, soft: ADMIN.successSoft },
  warning: { accent: ADMIN.warning, soft: ADMIN.warningSoft },
  danger: { accent: ADMIN.danger, soft: ADMIN.dangerSoft },
  info: { accent: ADMIN.info, soft: ADMIN.infoSoft },
};

export interface SummaryItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  tone?: KpiTone;
}

interface SummaryCardProps {
  title?: string;
  items: SummaryItem[];
}

export default function SummaryCard({ title = 'Resumen ejecutivo', items }: SummaryCardProps) {
  return (
    <AdminCard title={title}>
      <View style={styles.list}>
        {items.map((item, index) => {
          const palette = TONES[item.tone ?? 'active'];
          return (
            <View
              key={`${item.title}-${index}`}
              style={[styles.row, index === items.length - 1 && styles.rowLast]}
            >
              <View style={[styles.iconBox, { backgroundColor: palette.soft }]}>
                <Ionicons name={item.icon} size={16} color={palette.accent} />
              </View>
              <View style={styles.body}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.detail}>{item.detail}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </AdminCard>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    color: ADMIN.heading,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
  detail: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    lineHeight: 17,
  },
});
