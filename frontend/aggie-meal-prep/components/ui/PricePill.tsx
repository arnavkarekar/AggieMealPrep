import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { Icon } from './Icons';

export type PricePillSize = 'sm' | 'md' | 'lg';
export type PricePillTone = 'neutral' | 'brand' | 'subtle';

interface PricePillProps {
  amount: number;
  size?: PricePillSize;
  tone?: PricePillTone;
  editable?: boolean;
  suffix?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function PricePill({
  amount,
  size = 'md',
  tone = 'neutral',
  editable = false,
  suffix,
  onPress,
  style,
}: PricePillProps) {
  const { colors, mode } = useTheme();
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const formatted = safe.toFixed(2);

  const bg =
    tone === 'brand'
      ? colors.brandSoft
      : tone === 'subtle'
        ? colors.raised
        : colors.sunken;

  const borderColor =
    tone === 'brand'
      ? mode === 'light'
        ? 'rgba(80, 0, 0, 0.14)'
        : 'rgba(240, 138, 152, 0.22)'
      : mode === 'light'
        ? colors.line
        : colors.lineStrong;

  const textColor = tone === 'brand' ? colors.brandText : colors.ink;
  const symbolColor = tone === 'brand' ? colors.brandText : colors.muted;

  const content = (
    <View
      style={[
        styles.pill,
        size === 'sm' && styles.pillSm,
        size === 'md' && styles.pillMd,
        size === 'lg' && styles.pillLg,
        { backgroundColor: bg, borderColor },
        style,
      ]}
    >
      <View style={styles.amountRow}>
        <Text
          style={[
            styles.symbol,
            size === 'sm' && styles.symbolSm,
            size === 'lg' && styles.symbolLg,
            { color: symbolColor },
          ]}
        >
          $
        </Text>
        <Text
          style={[
            styles.digits,
            size === 'sm' && styles.digitsSm,
            size === 'lg' && styles.digitsLg,
            { color: textColor },
          ]}
        >
          {formatted}
        </Text>
      </View>
      {suffix ? (
        <Text
          style={[
            styles.suffix,
            size === 'sm' && styles.suffixSm,
            { color: symbolColor },
          ]}
        >
          {suffix}
        </Text>
      ) : null}
      {editable ? (
        <Icon
          name="edit"
          size={size === 'lg' ? 13 : 11}
          color={symbolColor}
          strokeWidth={2}
        />
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`Price $${formatted}${editable ? ', tap to edit' : ''}`}
        style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.pill,
    borderWidth: 1,
    gap: 5,
    alignSelf: 'flex-start',
  },
  pillSm: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillMd: {
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  pillLg: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    gap: 6,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  symbol: {
    fontFamily: FONTS.medium,
    fontSize: 11.5,
  },
  symbolSm: {
    fontSize: 10,
  },
  symbolLg: {
    fontSize: 13.5,
  },
  digits: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  digitsSm: {
    fontSize: 11.5,
  },
  digitsLg: {
    fontSize: 17,
    letterSpacing: -0.35,
  },
  suffix: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  suffixSm: {
    fontSize: 10.5,
  },
});
