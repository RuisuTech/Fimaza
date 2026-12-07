import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, Spacing } from '@/constants/theme';
import {
  CHART_GRID_RATIOS,
  formatCompact,
  niceMax,
  truncateLabel,
} from '@/components/charts/chartUtils';

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

interface BarChartProps {
  data: BarDatum[];
  height?: number;
  color?: string;
  valueFormatter?: (value: number) => string;
  orientation?: 'vertical' | 'horizontal';
  showValues?: boolean;
}

const VERTICAL_PADDING = { top: 26, right: 12, bottom: 34, left: 46 };
const HORIZONTAL_PADDING = { top: 8, right: 58, bottom: 18, left: 108 };

export default function BarChart({
  data,
  height,
  color = ADMIN.active,
  valueFormatter = formatCompact,
  orientation = 'vertical',
  showValues = true,
}: BarChartProps) {
  const [width, setWidth] = useState(0);
  const horizontal = orientation === 'horizontal';
  const padding = horizontal ? HORIZONTAL_PADDING : VERTICAL_PADDING;
  const resolvedHeight = horizontal
    ? height ?? Math.max(120, data.length * 34 + padding.top + padding.bottom)
    : height ?? 220;
  const chartWidth = Math.max(0, width - padding.left - padding.right);
  const chartHeight = Math.max(0, resolvedHeight - padding.top - padding.bottom);
  const rawMax = Math.max(0, ...data.map(item => item.value));
  const max = niceMax(rawMax);
  const step = useMemo(
    () => Math.ceil(data.length / (horizontal ? 1 : 9)),
    [data.length, horizontal],
  );

  if (data.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Sin datos para graficar.</Text>
      </View>
    );
  }

  const valueLabelsVisible = showValues && (horizontal || data.length <= 10);

  return (
    <View
      style={styles.wrapper}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={resolvedHeight}>
          {horizontal
            ? CHART_GRID_RATIOS.map(ratio => {
                const x = padding.left + chartWidth * ratio;
                return (
                  <G key={`grid-${ratio}`}>
                    <Line
                      x1={x}
                      y1={padding.top}
                      x2={x}
                      y2={padding.top + chartHeight}
                      stroke={ADMIN.rowBorder}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={x}
                      y={padding.top + chartHeight + 14}
                      fontSize={9}
                      fill={ADMIN.textMuted}
                      textAnchor="middle"
                    >
                      {valueFormatter(max * ratio)}
                    </SvgText>
                  </G>
                );
              })
            : CHART_GRID_RATIOS.map(ratio => {
                const y = padding.top + chartHeight * (1 - ratio);
                return (
                  <G key={`grid-${ratio}`}>
                    <Line
                      x1={padding.left}
                      y1={y}
                      x2={width - padding.right}
                      y2={y}
                      stroke={ADMIN.rowBorder}
                      strokeWidth={1}
                    />
                    <SvgText
                      x={padding.left - 8}
                      y={y + 4}
                      fontSize={9}
                      fill={ADMIN.textMuted}
                      textAnchor="end"
                    >
                      {valueFormatter(max * ratio)}
                    </SvgText>
                  </G>
                );
              })}

          {horizontal
            ? (() => {
                const rowHeight = chartHeight / data.length;
                const barHeight = Math.max(8, Math.min(22, rowHeight * 0.62));
                return data.map((item, index) => {
                  const y = padding.top + rowHeight * index + (rowHeight - barHeight) / 2;
                  const barWidth =
                    max > 0 ? Math.max(item.value > 0 ? 2 : 0, (item.value / max) * chartWidth) : 0;
                  return (
                    <G key={`${item.label}-${index}`}>
                      <SvgText
                        x={padding.left - 10}
                        y={y + barHeight / 2 + 3.5}
                        fontSize={10}
                        fill={ADMIN.text}
                        textAnchor="end"
                      >
                        {truncateLabel(item.label, 16)}
                      </SvgText>
                      <Rect
                        x={padding.left}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={4}
                        fill={item.color ?? color}
                      />
                      {valueLabelsVisible ? (
                        <SvgText
                          x={padding.left + barWidth + 6}
                          y={y + barHeight / 2 + 3.5}
                          fontSize={9}
                          fontWeight="600"
                          fill={ADMIN.textMuted}
                        >
                          {valueFormatter(item.value)}
                        </SvgText>
                      ) : null}
                    </G>
                  );
                });
              })()
            : (() => {
                const barSlot = data.length > 0 ? chartWidth / data.length : 0;
                const barWidth = Math.max(6, Math.min(42, barSlot * 0.56));
                return data.map((item, index) => {
                  const x = padding.left + barSlot * index + (barSlot - barWidth) / 2;
                  const barHeight = Math.max(
                    item.value > 0 ? 3 : 0,
                    (item.value / max) * chartHeight,
                  );
                  const y = padding.top + chartHeight - barHeight;
                  return (
                    <G key={`${item.label}-${index}`}>
                      {valueLabelsVisible && item.value > 0 ? (
                        <SvgText
                          x={x + barWidth / 2}
                          y={Math.max(padding.top - 6, y - 6)}
                          fontSize={9}
                          fontWeight="600"
                          fill={ADMIN.textMuted}
                          textAnchor="middle"
                        >
                          {valueFormatter(item.value)}
                        </SvgText>
                      ) : null}
                      <Rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={4}
                        fill={item.color ?? color}
                      />
                      {index % step === 0 ? (
                        <SvgText
                          x={x + barWidth / 2}
                          y={resolvedHeight - 12}
                          fontSize={9}
                          fill={ADMIN.textMuted}
                          textAnchor="middle"
                        >
                          {truncateLabel(item.label, 8)}
                        </SvgText>
                      ) : null}
                    </G>
                  );
                });
              })()}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    minHeight: 60,
  },
  empty: {
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
  },
  emptyText: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
  },
});
