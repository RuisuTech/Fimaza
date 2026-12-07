import React, { useEffect, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { ADMIN } from '@/constants/adminTheme';
import { BorderRadius, FontSize, FontWeight, TouchTarget } from '@/constants/theme';

export interface ModuleTab {
  label: string;
  route: string;
  active: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}

export default function ModuleTabs({ items }: { items: ModuleTab[] }) {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const positions = useRef<Record<string, { x: number; width: number }>>({});
  const activeRoute = items.find(item => item.active)?.route;

  useEffect(() => {
    if (!activeRoute) return;
    const position = positions.current[activeRoute];
    if (!position) return;
    scrollRef.current?.scrollTo({
      x: Math.max(0, position.x - 16),
      animated: true,
    });
  }, [activeRoute]);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scroll}
      style={styles.container}
    >
      <View style={styles.group}>
        {items.map(item => (
          <TouchableOpacity
            key={item.route}
            style={[styles.tab, item.active && styles.tabActive]}
            onPress={() => {
              if (item.active) return;
              Haptics.selectionAsync();
              router.replace(item.route as any);
            }}
            onLayout={event => {
              positions.current[item.route] = {
                x: event.nativeEvent.layout.x,
                width: event.nativeEvent.layout.width,
              };
              if (item.active) {
                scrollRef.current?.scrollTo({
                  x: Math.max(0, event.nativeEvent.layout.x - 16),
                  animated: false,
                });
              }
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.active }}
            hitSlop={6}
          >
            <View style={styles.labelRow}>
              {item.icon ? (
                <Ionicons
                  name={item.icon}
                  size={15}
                  color={item.active ? ADMIN.white : ADMIN.textMuted}
                />
              ) : null}
              <Text style={[styles.label, item.active && styles.labelActive]}>{item.label}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
    flexGrow: 0,
  },
  scroll: {
    paddingRight: 8,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: ADMIN.border,
    backgroundColor: ADMIN.card,
    borderRadius: BorderRadius.sm,
    padding: 4,
  },
  tab: {
    minHeight: TouchTarget.minimum,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm - 2,
    cursor: 'pointer',
  },
  tabActive: {
    backgroundColor: ADMIN.active,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
    fontWeight: FontWeight.medium,
  },
  labelActive: {
    color: ADMIN.white,
    fontWeight: FontWeight.semibold,
  },
});
