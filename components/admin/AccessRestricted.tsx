import React from 'react';
import { Text, StyleSheet } from 'react-native';
import AdminCard from '@/components/admin/AdminCard';
import AdminButton from '@/components/admin/AdminButton';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize } from '@/constants/theme';

interface AccessRestrictedProps {
  message: string;
  onBack: () => void;
}

export default function AccessRestricted({ message, onBack }: AccessRestrictedProps) {
  return (
    <AdminCard title="Acceso restringido">
      <Text style={styles.text}>{message}</Text>
      <AdminButton
        label="Retornar"
        variant="secondary"
        icon="arrow-back-outline"
        onPress={onBack}
      />
    </AdminCard>
  );
}

const styles = StyleSheet.create({
  text: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    lineHeight: 20,
    marginBottom: 14,
  },
});
