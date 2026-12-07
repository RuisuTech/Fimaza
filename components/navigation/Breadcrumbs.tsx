import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontSize, FontWeight, Spacing, TouchTarget } from '@/constants/theme';

export interface BreadcrumbItem {
  label: string;
  route?: string;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  homeRoute: string;
  backLabel?: string;
}

export default function Breadcrumbs({
  items,
  homeRoute,
  backLabel = 'Volver al panel',
}: BreadcrumbsProps) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isMobile = width < 700;

  const go = (route: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace(route as any);
  };

  return (
    <View style={[styles.row, isMobile && styles.rowMobile]}>
      <View style={styles.trail}>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <React.Fragment key={`${item.label}-${index}`}>
              {index > 0 ? (
                <Ionicons name="chevron-forward" size={13} color={ADMIN.textSoft} />
              ) : null}
              {item.route && !isLast ? (
                <TouchableOpacity
                  style={styles.crumbLink}
                  onPress={() => go(item.route as string)}
                  activeOpacity={0.7}
                  accessibilityRole="link"
                  accessibilityLabel={item.label}
                  hitSlop={4}
                >
                  {index === 0 ? (
                    <Ionicons name="home-outline" size={14} color={ADMIN.active} />
                  ) : null}
                  <Text style={styles.linkText}>{item.label}</Text>
                </TouchableOpacity>
              ) : (
                <Text
                  style={[styles.currentText, isLast && styles.currentTextLast]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              )}
            </React.Fragment>
          );
        })}
      </View>

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => go(homeRoute)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={4}
      >
        <Ionicons name="arrow-back" size={15} color={ADMIN.active} />
        <Text style={styles.backText}>{backLabel}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
    flexWrap: 'wrap',
  },
  rowMobile: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  trail: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  crumbLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
  },
  linkText: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  currentText: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
    flexShrink: 1,
  },
  currentTextLast: {
    color: ADMIN.heading,
    fontWeight: FontWeight.semibold,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TouchTarget.minimum,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: ADMIN.activeBorder,
    backgroundColor: ADMIN.activeSoft,
    cursor: 'pointer',
  },
  backText: {
    color: ADMIN.active,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
});
