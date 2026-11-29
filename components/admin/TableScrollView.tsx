import React, { useEffect, useRef } from 'react';
import {
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';

interface TableScrollViewProps {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

type ScrollableNode = HTMLElement & {
  getScrollableNode?: () => HTMLElement;
};

export default function TableScrollView({
  children,
  contentContainerStyle,
}: TableScrollViewProps) {
  const ref = useRef<ScrollView>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const instance = ref.current as unknown as ScrollableNode | null;
    const node = instance?.getScrollableNode?.() ?? instance;
    if (!node || typeof node.addEventListener !== 'function') return;

    const handleWheel = (event: WheelEvent) => {
      if (node.scrollWidth <= node.clientWidth + 1) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

      const atStart = node.scrollLeft <= 0 && event.deltaY < 0;
      const atEnd =
        node.scrollLeft + node.clientWidth >= node.scrollWidth - 1 && event.deltaY > 0;
      if (atStart || atEnd) return;

      node.scrollLeft += event.deltaY;
      event.preventDefault();
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => node.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator
      nestedScrollEnabled
      contentContainerStyle={contentContainerStyle}
      style={styles.scroll}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
  },
});
