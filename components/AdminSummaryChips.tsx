import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ADMIN } from '@/constants/adminTheme';
import { Spacing, BorderRadius, FontSize, FontWeight } from '@/constants/theme';

export type SummaryTone = 'default' | 'success' | 'warning' | 'muted';

export interface SummaryItem {
  label: string;
  value: number | string;
  tone?: SummaryTone;
}

const TONES: Record<SummaryTone, { background: string; border: string; text: string }> = {
  default: { background: ADMIN.activeSoft, border: ADMIN.activeBorder, text: ADMIN.info },
  success: { background: ADMIN.successSoft, border: ADMIN.successBorder, text: ADMIN.success },
  warning: { background: ADMIN.warningSoft, border: ADMIN.warningBorder, text: ADMIN.warning },
  muted: { background: ADMIN.cardHeader, border: ADMIN.grayBorder, text: ADMIN.grayText },
};

export default function AdminSummaryChips({ items }: { items: SummaryItem[] }) {
  return (
    <View style={styles.row}>
      {items.map(item => {
        const tone = TONES[item.tone ?? 'default'];
        return (
          <View
            key={item.label}
            style={[
              styles.chip,
              { backgroundColor: tone.background, borderColor: tone.border },
            ]}
          >
            <Text style={[styles.label, { color: tone.text }]}>{item.label}</Text>
            <Text style={[styles.value, { color: tone.text }]}>{item.value}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  label: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  value: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.bold,
  },
});
