import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { hapticSelect } from '@/utils/haptics';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  fullWidth = false,
  compact = false,
  style,
}: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  const [layouts, setLayouts] = useState<Record<number, { x: number; width: number }>>({});
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  const translateX = useMemo(() => new Animated.Value(0), []);
  const pillWidth = useMemo(() => new Animated.Value(0), []);
  const initialized = useRef(false);

  useEffect(() => {
    const target = layouts[activeIdx];
    if (!target) return;

    if (!initialized.current) {
      translateX.setValue(target.x);
      pillWidth.setValue(target.width);
      initialized.current = true;
      return;
    }

    Animated.parallel([
      Animated.timing(translateX, {
        toValue: target.x,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(pillWidth, {
        toValue: target.width,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [activeIdx, layouts, translateX, pillWidth]);

  const handleLayout = (idx: number) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const curr = prev[idx];
      if (curr && Math.abs(curr.x - x) < 0.5 && Math.abs(curr.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [idx]: { x, width } };
    });
  };

  const hasLayout = !!layouts[activeIdx];

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: colors.sunken },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {hasLayout ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slider,
            {
              backgroundColor: colors.brand,
              transform: [{ translateX }],
              width: pillWidth,
            },
          ]}
        />
      ) : null}

      {options.map((opt, idx) => {
        const isActive = idx === activeIdx;
        return (
          <Pressable
            key={String(opt.value)}
            onLayout={handleLayout(idx)}
            onPress={() => {
              hapticSelect();
              onChange(opt.value);
            }}
            style={({ pressed }) => [
              styles.btn,
              compact ? styles.btnCompact : styles.btnNormal,
              fullWidth && styles.btnFull,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text
              style={[
                styles.label,
                compact && styles.labelCompact,
                {
                  color: isActive ? colors.brandInk : colors.muted,
                  fontFamily: isActive ? FONTS.semiBold : FONTS.medium,
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.pill,
    position: 'relative',
    alignSelf: 'flex-start',
  },
  fullWidth: {
    width: '100%',
    alignSelf: 'stretch',
  },
  slider: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: RADII.pill,
  },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.pill,
    zIndex: 1,
  },
  btnNormal: {
    minHeight: 36,
    paddingHorizontal: 16,
  },
  btnCompact: {
    minHeight: 30,
    paddingHorizontal: 11,
  },
  btnFull: {
    flex: 1,
  },
  label: {
    fontSize: 13.5,
  },
  labelCompact: {
    fontSize: 12,
  },
});
