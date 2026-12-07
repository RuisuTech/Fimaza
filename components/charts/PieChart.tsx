import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { ADMIN } from '@/constants/adminTheme';
import { FontSize, FontWeight, Spacing } from '@/constants/theme';
import { arcPath, colorAt } from '@/components/charts/chartUtils';

export interface PieDatum {
  label: string;
  value: number;
  color?: string;
}

interface PieChartProps {
  data: PieDatum[];
  size?: number;
  donut?: boolean;
  centerLabel?: string;
  valueFormatter?: (value: number) => string;
}

export default function PieChart({
  data,
  size = 190,
  donut = true,
  centerLabel,
  valueFormatter = (value: number) => String(Math.round(value)),
}: PieChartProps) {
  const positive = data.filter(item => item.value > 0);
  const total = positive.reduce((sum, item) => sum + item.value, 0);

  if (total <= 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Sin datos para graficar.</Text>
      </View>
    );
  }

  const radius = size / 2 - 4;
  const innerRadius = radius * 0.58;
  const cx = size / 2;
  const cy = size / 2;
  let angle = -Math.PI / 2;

  return (
    <View style={styles.wrapper}>
      <Svg width={size} height={size}>
        {positive.length === 1 ? (
          <Circle cx={cx} cy={cy} r={radius} fill={positive[0].color ?? colorAt(0)} />
        ) : (
          positive.map((item, index) => {
            const portion = item.value / total;
            const start = angle;
            const end = angle + portion * Math.PI * 2;
            angle = end;
            return (
              <Path
                key={`${item.label}-${index}`}
                d={arcPath(cx, cy, radius, start, end)}
                fill={item.color ?? colorAt(index)}
                stroke={ADMIN.card}
                strokeWidth={1.5}
              />
            );
          })
        )}
        {donut ? <Circle cx={cx} cy={cy} r={innerRadius} fill={ADMIN.card} /> : null}
        {donut ? (
          <SvgText
            x={cx}
            y={cy - 4}
            fontSize={17}
            fontWeight="800"
            fill={ADMIN.heading}
            textAnchor="middle"
          >
            {valueFormatter(total)}
          </SvgText>
        ) : null}
        {donut ? (
          <SvgText
            x={cx}
            y={cy + 13}
            fontSize={9}
            fontWeight="600"
            fill={ADMIN.textMuted}
            textAnchor="middle"
          >
            {centerLabel ?? 'total'}
          </SvgText>
        ) : null}
      </Svg>

      <View style={styles.legend}>
        {positive.map((item, index) => {
          const pct = Math.round((item.value / total) * 100);
          return (
            <View key={`${item.label}-legend`} style={styles.legendRow}>
              <View
                style={[styles.dot, { backgroundColor: item.color ?? colorAt(index) }]}
              />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {item.label}
              </Text>
              <Text style={styles.legendValue}>{valueFormatter(item.value)}</Text>
              <Text style={styles.legendPct}>{pct}%</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.lg,
  },
  legend: {
    flex: 1,
    minWidth: 160,
    gap: 7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    minWidth: 0,
    color: ADMIN.text,
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
  },
  legendValue: {
    color: ADMIN.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  legendPct: {
    width: 34,
    textAlign: 'right',
    color: ADMIN.heading,
    fontSize: 10,
    fontWeight: FontWeight.bold,
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    color: ADMIN.textMuted,
    fontSize: FontSize.sm,
  },
});
