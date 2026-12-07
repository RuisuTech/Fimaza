import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontWeight, Spacing } from '@/constants/theme';

export interface ActiveFilter {
  key: string;
  label: string;
  value: string;
  onClear?: () => void;
}

interface FilterChipsProps {
  items: ActiveFilter[];
}

export default function FilterChips({ items }: FilterChipsProps) {
  if (items.length === 0) return null;

  return (
    <View style={styles.row}>
      {items.map(item => {
        const content = (
          <>
            <Text style={styles.label}>{item.label}</Text>
            <Text style={styles.value} numberOfLines={1}>
              {item.value}
            </Text>
            {item.onClear ? (
              <Ionicons name="close" size={13} color={ADMIN.active} />
            ) : null}
          </>
        );

        return item.onClear ? (
          <TouchableOpacity
            key={item.key}
            style={styles.chip}
            onPress={item.onClear}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Quitar filtro ${item.label}: ${item.value}`}
          >
            {content}
          </TouchableOpacity>
        ) : (
          <View key={item.key} style={styles.chip}>
            {content}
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
    marginTop: Spacing.md,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    backgroundColor: ADMIN.activeSoft,
    borderWidth: 1,
    borderColor: ADMIN.activeBorder,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    color: ADMIN.textMuted,
    fontSize: 10,
    fontWeight: FontWeight.semibold,
  },
  value: {
    maxWidth: 180,
    color: ADMIN.active,
    fontSize: 11,
    fontWeight: FontWeight.bold,
  },
});
