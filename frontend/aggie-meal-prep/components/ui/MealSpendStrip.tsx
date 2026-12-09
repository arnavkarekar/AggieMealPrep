import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { formatPrice } from '@/store/seedData';
import { Icon } from './Icons';

interface MealSpendStripProps {
  spend: number;
  mealCount: number;
  onPress?: () => void;
}

export function MealSpendStrip({ spend, mealCount, onPress }: MealSpendStripProps) {
  const { colors } = useTheme();
  const safeSpend = Number.isFinite(spend) ? Math.max(0, spend) : 0;
  const avg = mealCount > 0 ? safeSpend / mealCount : 0;

  const subText =
    mealCount === 0
      ? 'No meals logged yet'
      : `${mealCount} ${mealCount === 1 ? 'meal' : 'meals'} · avg ${formatPrice(avg)}/meal`;

  const inner = (
    <View style={[styles.strip, { borderTopColor: colors.line }]}>
      <View style={[styles.iconBadge, { backgroundColor: colors.brandSoft }]}>
        <Icon name="dollar" size={16} color={colors.brandText} strokeWidth={2} />
      </View>

      <View style={styles.meta}>
        <Text style={[styles.title, { color: colors.ink }]}>Today&apos;s meal spend</Text>
        <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
          {subText}
        </Text>
      </View>

      <View style={styles.right}>
        <View style={styles.amountRow}>
          <Text style={[styles.symbol, { color: colors.muted }]}>$</Text>
          <Text style={[styles.amount, { color: colors.ink }]}>{safeSpend.toFixed(2)}</Text>
        </View>
        {onPress ? <Icon name="chevronRight" size={16} color={colors.muted} /> : null}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Today's meal spend ${formatPrice(safeSpend)} across ${mealCount} meals`}
        style={({ pressed }) => [
          styles.pressable,
          pressed && { opacity: 0.72 },
        ]}
      >
        {inner}
      </Pressable>
    );
  }

  return inner;
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: RADII.sm,
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
    letterSpacing: -0.15,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  symbol: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  amount: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
});
