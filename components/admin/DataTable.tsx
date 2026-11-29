import React, { ReactNode } from 'react';
import { ActivityIndicator, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontSize, FontWeight, Spacing } from '@/constants/theme';
import TableScrollView from '@/components/admin/TableScrollView';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  flex: number;
  align?: 'left' | 'center' | 'right';
  render: (row: T, index: number) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  keyExtractor: (row: T, index: number) => string;
  minWidth?: number;
  emptyText?: string;
  emptyHint?: string;
  loading?: boolean;
  loadingText?: string;
}

export default function DataTable<T>({
  columns,
  rows,
  keyExtractor,
  minWidth = 640,
  emptyText = 'Sin registros',
  emptyHint,
  loading = false,
  loadingText = 'Cargando información…',
}: DataTableProps<T>) {
  return (
    <TableScrollView contentContainerStyle={styles.scrollContent}>
      <View style={[styles.table, { minWidth }]}>
        <View style={styles.header}>
          {columns.map(column => (
            <Text
              key={column.key}
              accessibilityRole="header"
              style={[
                styles.th,
                { flex: column.flex, textAlign: column.align ?? 'left' },
              ]}
              numberOfLines={2}
            >
              {column.label}
            </Text>
          ))}
        </View>

        {loading ? (
          <View style={styles.stateBlock}>
            <ActivityIndicator size="small" color={ADMIN.active} />
            <Text style={styles.emptyTitle}>{loadingText}</Text>
          </View>
        ) : rows.length === 0 ? (
          <View style={styles.stateBlock}>
            <View style={styles.emptyIcon}>
              <Ionicons name="file-tray-outline" size={24} color={ADMIN.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>{emptyText}</Text>
            {emptyHint ? <Text style={styles.emptyHint}>{emptyHint}</Text> : null}
          </View>
        ) : (
          rows.map((row, index) => (
            <View key={keyExtractor(row, index)} style={styles.row}>
              {columns.map(column => (
                <View
                  key={column.key}
                  style={[
                    styles.td,
                    { flex: column.flex },
                    column.align === 'center' && styles.alignCenter,
                    column.align === 'right' && styles.alignRight,
                  ]}
                >
                  {column.render(row, index)}
                </View>
              ))}
            </View>
          ))
        )}
      </View>
    </TableScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
  },
  table: {
    width: '100%',
    borderWidth: 1,
    borderColor: ADMIN.border,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    backgroundColor: ADMIN.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ADMIN.tableHead,
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.border,
  },
  th: {
    color: ADMIN.tableHeadText,
    fontSize: 11,
    fontWeight: FontWeight.bold,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: ADMIN.rowBorder,
    backgroundColor: ADMIN.card,
  },
  td: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  alignCenter: {
    alignItems: 'center',
  },
  alignRight: {
    alignItems: 'flex-end',
  },
  stateBlock: {
    paddingVertical: 44,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: ADMIN.cardHeader,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    textAlign: 'center',
  },
  emptyHint: {
    color: ADMIN.textSoft,
    fontSize: FontSize.xs,
    textAlign: 'center',
    maxWidth: 360,
    lineHeight: 18,
  },
});
