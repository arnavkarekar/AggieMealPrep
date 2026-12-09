import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { UnitSystem, WeightPoint, WeightRange } from '@/store/types';
import { formatWeightNumber } from '@/store/seedData';
import { SegmentedControl } from './SegmentedControl';
import { hapticSelect, hapticTap } from '@/utils/haptics';

interface WeightChartProps {
  seriesByRange: Record<WeightRange, WeightPoint[]>;
  units: UnitSystem;
  onPressLogWeight?: () => void;
}

const RANGE_OPTIONS: { value: WeightRange; label: WeightRange }[] = [
  { value: '7D', label: '7D' },
  { value: '14D', label: '14D' },
  { value: '30D', label: '30D' },
];

const BASELINE_Y = 92;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function WeightChart({ seriesByRange, units, onPressLogWeight }: WeightChartProps) {
  const { colors } = useTheme();
  const [range, setRange] = useState<WeightRange>('7D');
  const series = seriesByRange[range] || [];
  const [selectedIdx, setSelectedIdx] = useState<number>(Math.max(0, series.length - 1));

  // Rise-from-0 animation on mount and when switching range
  const [rise, setRise] = useState(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startTime = Date.now();
    const duration = 760;

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    // No setRise(0) here: the first frame below computes t ≈ 0 anyway, so
    // resetting synchronously only bought an extra render pass.

    const tick = () => {
      const t = Math.min(1, (Date.now() - startTime) / duration);
      setRise(easeOutCubic(t));
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [range]);

  const safeIdx = Math.max(0, Math.min(series.length - 1, selectedIdx));
  const active = series[safeIdx] || { label: 'Today', w: 164.2 };
  const first = series[0] || active;
  const deltaLb = active.w - first.w;
  const deltaSign = deltaLb <= 0 ? '↓' : '↑';
  const unitLabel = units === 'metric' ? 'kg' : 'lb';
  const displayDelta =
    units === 'metric'
      ? Math.abs(deltaLb * 0.453592).toFixed(1)
      : Math.abs(deltaLb).toFixed(1);

  const minW = Math.min(...series.map((d) => d.w)) - 0.6;
  const maxW = Math.max(...series.map((d) => d.w)) + 0.6;
  const span = Math.max(0.5, maxW - minW);

  const coords = series.map((pt, i) => {
    const x = 10 + (i / Math.max(1, series.length - 1)) * 300;
    const targetY = 82 - ((pt.w - minW) / span) * 56;
    const y = BASELINE_Y - (BASELINE_Y - targetY) * rise;
    return { ...pt, x, y, i };
  });

  const pathD = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');

  const areaD =
    coords.length > 0
      ? `${pathD} L${coords[coords.length - 1].x.toFixed(1)},${BASELINE_Y} L${coords[0].x.toFixed(1)},${BASELINE_Y} Z`
      : '';

  const selPt = coords[safeIdx] || coords[0];
  const pillWidth = 82;
  const pillHeight = 22;
  const pillX = selPt
    ? Math.max(pillWidth / 2 + 4, Math.min(320 - pillWidth / 2 - 4, selPt.x))
    : 160;
  const pillY = selPt ? Math.max(16, selPt.y - 26) : 24;

  const handleRangeChange = (next: WeightRange) => {
    setRange(next);
    setSelectedIdx(Math.max(0, (seriesByRange[next]?.length || 1) - 1));
  };

  return (
    <View>
      <View style={styles.head}>
        <View style={styles.stat}>
          <View style={styles.weightRow}>
            <Text style={[styles.weightVal, { color: colors.ink }]}>
              {formatWeightNumber(active.w, units)}
              <Text style={[styles.weightUnit, { color: colors.muted }]}> {unitLabel}</Text>
            </Text>
            {onPressLogWeight ? (
              <Pressable
                onPress={() => {
                  hapticTap();
                  onPressLogWeight();
                }}
                style={({ pressed }) => [
                  styles.logBtn,
                  {
                    backgroundColor: colors.brandSoft,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text style={[styles.logBtnText, { color: colors.brandText }]}>+ Weigh-in</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={[styles.delta, { color: colors.muted }]}>
            {deltaSign} {displayDelta} {unitLabel} since {first.label} · {active.label}
          </Text>
        </View>

        <SegmentedControl
          options={RANGE_OPTIONS}
          value={range}
          onChange={handleRangeChange}
          compact
        />
      </View>

      <View style={styles.chartWrap}>
        <Svg width="100%" height={116} viewBox="0 0 320 116">
          <Defs>
            <LinearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={colors.brand} stopOpacity={0.16} />
              <Stop offset="100%" stopColor={colors.brand} stopOpacity={0} />
            </LinearGradient>
          </Defs>

          <Line x1="10" y1="26" x2="310" y2="26" stroke={colors.line} strokeDasharray="3 3" />
          <Line x1="10" y1="56" x2="310" y2="56" stroke={colors.line} strokeDasharray="3 3" />
          <Line x1="10" y1="86" x2="310" y2="86" stroke={colors.line} strokeDasharray="3 3" />

          {areaD ? <Path d={areaD} fill="url(#weightAreaGrad)" /> : null}

          <Path
            d={pathD}
            fill="none"
            stroke={colors.ink}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {selPt ? (
            <Line
              x1={selPt.x}
              y1={selPt.y}
              x2={selPt.x}
              y2={BASELINE_Y}
              stroke={colors.brandText}
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          ) : null}

          {coords.map((pt) => {
            const isSel = pt.i === safeIdx;
            return (
              <G
                key={pt.label + pt.i}
                onPress={() => {
                  hapticSelect();
                  setSelectedIdx(pt.i);
                }}
              >
                <Circle cx={pt.x} cy={pt.y} r={16} fill="transparent" />
                <Circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSel ? 4.5 : 2.8}
                  fill={isSel ? colors.surface : colors.ink}
                  stroke={isSel ? colors.brandText : 'none'}
                  strokeWidth={2.2}
                />
              </G>
            );
          })}

          {selPt && rise > 0.25 ? (
            <G opacity={Math.min(1, (rise - 0.25) / 0.45)}>
              <Rect
                x={pillX - pillWidth / 2}
                y={pillY - pillHeight / 2}
                width={pillWidth}
                height={pillHeight}
                rx={pillHeight / 2}
                fill={colors.sunken}
                stroke={colors.lineStrong}
                strokeWidth={1}
              />
              <SvgText
                x={pillX}
                y={pillY + 3.5}
                textAnchor="middle"
                fontFamily={FONTS.semiBold}
                fontSize={10.5}
                fill={colors.ink}
              >
                {`${formatWeightNumber(selPt.w, units)} ${unitLabel}`}
              </SvgText>
            </G>
          ) : null}
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    flexWrap: 'wrap',
  },
  stat: {
    flex: 1,
    minWidth: 160,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  weightVal: {
    fontFamily: FONTS.displayBold,
    fontSize: 28,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  weightUnit: {
    fontFamily: FONTS.regular,
    fontSize: 14,
  },
  logBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  logBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  delta: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginTop: 2,
  },
  chartWrap: {
    marginTop: 10,
  },
});
