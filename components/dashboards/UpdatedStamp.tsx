import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontSize, FontWeight } from '@/constants/theme';
import { formatDateTime } from '@/lib/dates';

interface UpdatedStampProps {
  updatedAt: Date;
}

export default function UpdatedStamp({ updatedAt }: UpdatedStampProps) {
  return (
    <View style={styles.pill}>
      <Ionicons name="time-outline" size={13} color={ADMIN.textMuted} />
      <Text style={styles.text}>Última actualización: {formatDateTime(updatedAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: ADMIN.graySoft,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 4,
  },
  text: {
    color: ADMIN.textMuted,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
});
