import React, { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';

interface MacroBarsProps {
  p: number;
  pGoal: number;
  c: number;
  cGoal: number;
  f: number;
  fGoal: number;
}

function AnimatedProgressTrack({ pct, color }: { pct: number; color: string }) {
  const { colors } = useTheme();
  const anim = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, anim]);

  const width = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.track, { backgroundColor: colors.track }]}>
      <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

export function MacroBars({ p, pGoal, c, cGoal, f, fGoal }: MacroBarsProps) {
  const { colors } = useTheme();

  const items = [
    { label: 'Protein', val: p, goal: pGoal, color: colors.p },
    { label: 'Carbs', val: c, goal: cGoal, color: colors.c },
    { label: 'Fat', val: f, goal: fGoal, color: colors.f },
  ];

  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, Math.round((item.val / Math.max(1, item.goal)) * 100)));
        return (
          <View key={item.label} style={styles.col}>
            <View style={styles.labelRow}>
              <View style={[styles.dot, { backgroundColor: item.color }]} />
              <Text style={[styles.label, { color: colors.muted }]}>{item.label}</Text>
            </View>
            <Text style={[styles.val, { color: colors.ink }]}>
              {Math.round(item.val)}g
              <Text style={[styles.goal, { color: colors.muted }]}>/{item.goal}g</Text>
            </Text>
            <AnimatedProgressTrack pct={pct} color={item.color} />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 18,
  },
  col: {
    flex: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 12.5,
  },
  val: {
    fontFamily: FONTS.semiBold,
    fontSize: 17,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  goal: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  track: {
    height: 5,
    borderRadius: 3,
    marginTop: 8,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});
