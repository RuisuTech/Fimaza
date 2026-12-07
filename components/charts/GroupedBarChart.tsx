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

export interface BarSeries {
  name: string;
  color: string;
  values: number[];
}

interface GroupedBarChartProps {
  labels: string[];
  series: BarSeries[];
  height?: number;
  valueFormatter?: (value: number) => string;
  showValues?: boolean;
}

const PADDING = { top: 24, right: 12, bottom: 36, left: 46 };

export default function GroupedBarChart({
  labels,
  series,
  height = 240,
  valueFormatter = formatCompact,
  showValues = true,
}: GroupedBarChartProps) {
  const [width, setWidth] = useState(0);
  const rawMax = Math.max(0, ...series.flatMap(item => item.values));
  const max = niceMax(rawMax);
  const chartWidth = Math.max(0, width - PADDING.left - PADDING.right);
  const chartHeight = Math.max(0, height - PADDING.top - PADDING.bottom);
  const slot = labels.length > 0 ? chartWidth / labels.length : 0;
  const groupWidth = slot * 0.66;
  const barWidth = Math.max(3, groupWidth / Math.max(1, series.length));
  const step = useMemo(() => Math.ceil(labels.length / 9), [labels.length]);
  const valuesVisible = showValues && labels.length <= 8 && barWidth >= 14;

  if (labels.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Sin datos para graficar.</Text>
      </View>
    );
  }

  return (
    <View
      style={styles.wrapper}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {CHART_GRID_RATIOS.map(ratio => {
            const y = PADDING.top + chartHeight * (1 - ratio);
            return (
              <G key={`grid-${ratio}`}>
                <Line
                  x1={PADDING.left}
                  y1={y}
                  x2={width - PADDING.right}
                  y2={y}
                  stroke={ADMIN.rowBorder}
                  strokeWidth={1}
                />
                <SvgText
                  x={PADDING.left - 8}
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

          {labels.map((label, labelIndex) => {
            const groupStart = PADDING.left + slot * labelIndex + (slot - groupWidth) / 2;
            return (
              <G key={`${label}-${labelIndex}`}>
                {series.map((item, seriesIndex) => {
                  const value = item.values[labelIndex] ?? 0;
                  const barHeight = Math.max(
                    value > 0 ? 3 : 0,
                    (value / max) * chartHeight,
                  );
                  const x = groupStart + barWidth * seriesIndex;
                  return (
                    <G key={`${item.name}-${labelIndex}`}>
                      {valuesVisible && value > 0 ? (
                        <SvgText
                          x={x + Math.max(3, barWidth - 2) / 2}
                          y={Math.max(PADDING.top - 6, PADDING.top + chartHeight - barHeight - 5)}
                          fontSize={8}
                          fontWeight="600"
                          fill={ADMIN.textMuted}
                          textAnchor="middle"
                        >
                          {valueFormatter(value)}
                        </SvgText>
                      ) : null}
                      <Rect
                        x={x}
                        y={PADDING.top + chartHeight - barHeight}
                        width={Math.max(3, barWidth - 2)}
                        height={barHeight}
                        rx={3}
                        fill={item.color}
                      />
                    </G>
                  );
                })}
                {labelIndex % step === 0 ? (
                  <SvgText
                    x={groupStart + groupWidth / 2}
                    y={height - 12}
                    fontSize={9}
                    fill={ADMIN.textMuted}
                    textAnchor="middle"
                  >
                    {truncateLabel(label, 7)}
                  </SvgText>
                ) : null}
              </G>
            );
          })}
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
