import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';

interface ChartLegendProps {
  items: { name: string; color: string }[];
}

export default function ChartLegend({ items }: ChartLegendProps) {
  return (
    <View style={styles.row}>
      {items.map(item => (
        <View key={item.name} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: item.color }]} />
          <Text style={styles.label}>{item.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  label: {
    color: ADMIN.grayText,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
});
