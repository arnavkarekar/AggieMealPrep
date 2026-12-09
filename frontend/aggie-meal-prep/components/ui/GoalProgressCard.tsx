import React, { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';
import { UnitSystem } from '@/store/types';
import { formatWeightNumber } from '@/store/seedData';

interface GoalProgressCardProps {
  startLb: number;
  currentLb: number;
  goalLb: number;
  rateLbPerWeek: number;
  units: UnitSystem;
}

export function GoalProgressCard({
  startLb,
  currentLb,
  goalLb,
  rateLbPerWeek,
  units,
}: GoalProgressCardProps) {
  const { colors } = useTheme();
  const unitLabel = units === 'metric' ? 'kg' : 'lb';

  const isLosing = goalLb <= startLb;
  const totalSpan = Math.max(0.5, Math.abs(startLb - goalLb));
  const doneSpan = isLosing ? startLb - currentLb : currentLb - startLb;
  const pct = Math.max(0, Math.min(100, (doneSpan / totalSpan) * 100));
  const remainingLb = Math.max(0, isLosing ? currentLb - goalLb : goalLb - currentLb);

  const pace = Math.max(0.25, Math.abs(rateLbPerWeek) || 1);
  const weeksLeft = Math.ceil(remainingLb / pace);
  const targetDate = new Date(2025, 10, 25);
  targetDate.setDate(targetDate.getDate() + weeksLeft * 7);
  const dateLabel = targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const startStr =
    units === 'metric' ? formatWeightNumber(startLb, units) : `${Math.round(startLb)}`;
  const goalStr =
    units === 'metric' ? formatWeightNumber(goalLb, units) : `${Math.round(goalLb)}`;
  const remStr =
    units === 'metric' ? (remainingLb * 0.453592).toFixed(1) : remainingLb.toFixed(1);

  const animPct = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    Animated.timing(animPct, {
      toValue: pct,
      duration: 720,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, animPct]);

  const widthPct = animPct.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.ink }]}>Goal Progress</Text>
        <Text style={[styles.range, { color: colors.brandText }]}>
          {startStr} → {goalStr} {unitLabel}
        </Text>
      </View>

      <View style={[styles.bar, { backgroundColor: colors.track }]}>
        <Animated.View
          style={[styles.fill, { width: widthPct, backgroundColor: colors.brand }]}
        />
        <Animated.View
          style={[
            styles.tick,
            {
              left: widthPct,
              backgroundColor: colors.ink,
            },
          ]}
        />
      </View>

      <View style={[styles.kv, { borderTopColor: colors.line }]}>
        <Text style={[styles.kvLeft, { color: colors.muted }]}>
          {remStr} {unitLabel} to goal ({Math.round(pct)}%)
        </Text>
        <Text style={[styles.kvRight, { color: colors.ink }]}>
          {remainingLb <= 0.05 ? 'Goal reached' : `${dateLabel} target`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 12,
  },
  title: {
    fontFamily: FONTS.displayBold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  range: {
    fontFamily: FONTS.semiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  bar: {
    height: 8,
    borderRadius: 4,
    marginVertical: 16,
    position: 'relative',
    justifyContent: 'center',
  },
  fill: {
    height: 8,
    borderRadius: 4,
  },
  tick: {
    position: 'absolute',
    top: -4,
    width: 2.5,
    height: 16,
    borderRadius: 2,
    marginLeft: -1.25,
  },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  kvLeft: {
    fontFamily: FONTS.regular,
    fontSize: 14,
  },
  kvRight: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
});
