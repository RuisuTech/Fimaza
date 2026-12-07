import React from 'react';
import { View, StyleSheet } from 'react-native';
import AdminButton from '@/components/admin/AdminButton';
import UpdatedStamp from '@/components/dashboards/UpdatedStamp';
import { Spacing } from '@/constants/theme';

interface DashboardToolbarProps {
  updatedAt: Date;
  onRefresh: () => void;
  refreshing?: boolean;
}

export default function DashboardToolbar({
  updatedAt,
  onRefresh,
  refreshing = false,
}: DashboardToolbarProps) {
  return (
    <View style={styles.row}>
      <UpdatedStamp updatedAt={updatedAt} />
      <AdminButton
        label={refreshing ? 'Actualizando…' : 'Actualizar'}
        icon="refresh-outline"
        variant="secondary"
        size="sm"
        onPress={onRefresh}
        disabled={refreshing}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
});
