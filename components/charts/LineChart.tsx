import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, Spacing } from '@/constants/theme';
import {
  CHART_GRID_RATIOS,
  formatCompact,
  niceMax,
  truncateLabel,
} from '@/components/charts/chartUtils';

export interface LineSeries {
  name: string;
  color: string;
  values: number[];
}

interface LineChartProps {
  labels: string[];
  series: LineSeries[];
  height?: number;
  valueFormatter?: (value: number) => string;
  showLastValues?: boolean;
}

export default function LineChart({
  labels,
  series,
  height = 240,
  valueFormatter = formatCompact,
  showLastValues = true,
}: LineChartProps) {
  const [width, setWidth] = useState(0);
  const rawMax = Math.max(0, ...series.flatMap(item => item.values));
  const max = niceMax(rawMax);
  const showLabels = showLastValues && series.length === 1;
  const padding = { top: 20, right: showLabels ? 52 : 16, bottom: 36, left: 46 };
  const chartWidth = Math.max(0, width - padding.left - padding.right);
  const chartHeight = Math.max(0, height - padding.top - padding.bottom);
  const count = Math.max(1, labels.length);
  const stepX = count > 1 ? chartWidth / (count - 1) : 0;
  const labelStep = useMemo(() => Math.ceil(labels.length / 8), [labels.length]);

  if (labels.length === 0 || series.length === 0) {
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

          {series.map(item => {
            const points = item.values.map((value, index) => {
              const x =
                count > 1 ? padding.left + stepX * index : padding.left + chartWidth / 2;
              const y = padding.top + chartHeight - (value / max) * chartHeight;
              return { x, y, value };
            });

            const path = points
              .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
              .join(' ');

            const last = points[points.length - 1];

            return (
              <G key={item.name}>
                <Path
                  d={path}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.map((point, index) => (
                  <Circle
                    key={`${item.name}-${index}`}
                    cx={point.x}
                    cy={point.y}
                    r={3}
                    fill={ADMIN.card}
                    stroke={item.color}
                    strokeWidth={2}
                  />
                ))}
                {showLabels && last ? (
                  <SvgText
                    x={Math.min(width - 4, last.x + 8)}
                    y={Math.max(padding.top + 8, last.y - 8)}
                    fontSize={9}
                    fontWeight="700"
                    fill={item.color}
                    textAnchor="start"
                  >
                    {valueFormatter(last.value)}
                  </SvgText>
                ) : null}
              </G>
            );
          })}

          {labels.map((label, index) =>
            index % labelStep === 0 ? (
              <SvgText
                key={`label-${label}-${index}`}
                x={count > 1 ? padding.left + stepX * index : padding.left + chartWidth / 2}
                y={height - 12}
                fontSize={9}
                fill={ADMIN.textMuted}
                textAnchor="middle"
              >
                {truncateLabel(label, 7)}
              </SvgText>
            ) : null,
          )}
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
