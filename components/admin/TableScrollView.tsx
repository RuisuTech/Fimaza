import React from 'react';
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

export default function TableScrollView({
  children,
  contentContainerStyle,
}: TableScrollViewProps) {
  const handleWheel = (event: any) => {
    const node = event.currentTarget as HTMLElement | null;
    if (!node || typeof node.scrollWidth !== 'number') return;
    if (node.scrollWidth <= node.clientWidth + 1) return;
    if (!event.shiftKey) return;
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;

    const atStart = node.scrollLeft <= 0 && event.deltaY < 0;
    const atEnd =
      node.scrollLeft + node.clientWidth >= node.scrollWidth - 1 && event.deltaY > 0;
    if (atStart || atEnd) return;

    node.scrollLeft += event.deltaY;
    event.preventDefault();
  };

  const webProps = Platform.OS === 'web' ? { onWheel: handleWheel } : {};

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator
      nestedScrollEnabled
      contentContainerStyle={contentContainerStyle}
      style={styles.scroll}
      {...(webProps as any)}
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
