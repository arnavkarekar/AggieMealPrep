import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { Icon } from './Icons';
import { hapticSelect } from '@/utils/haptics';

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unitLabel?: string;
  showPresets?: boolean;
}

export function QuantityStepper({
  value,
  onChange,
  step = 0.5,
  min = 0.5,
  max = 20,
  unitLabel = 'servings',
  showPresets = false,
}: QuantityStepperProps) {
  const { colors } = useTheme();
  const numScale = useMemo(() => new Animated.Value(1), []);
  const minusScale = useMemo(() => new Animated.Value(1), []);
  const plusScale = useMemo(() => new Animated.Value(1), []);
  const prevVal = useRef(value);

  useEffect(() => {
    if (prevVal.current !== value) {
      prevVal.current = value;
      numScale.setValue(1.22);
      Animated.spring(numScale, {
        toValue: 1,
        stiffness: 380,
        damping: 18,
        useNativeDriver: true,
      }).start();
    }
  }, [value, numScale]);

  const animateBtn = (anim: Animated.Value, to: number) => {
    Animated.spring(anim, {
      toValue: to,
      stiffness: 420,
      damping: 22,
      useNativeDriver: true,
    }).start();
  };

  const dec = () => {
    hapticSelect();
    const next = Math.max(min, Math.round((value - step) * 10) / 10);
    onChange(next);
  };

  const inc = () => {
    hapticSelect();
    const next = Math.min(max, Math.round((value + step) * 10) / 10);
    onChange(next);
  };

  const canDec = value > min;
  const canInc = value < max;

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.capsule,
          { backgroundColor: colors.sunken, borderColor: colors.lineStrong },
        ]}
      >
        <Pressable
          onPress={dec}
          disabled={!canDec}
          onPressIn={() => animateBtn(minusScale, 0.88)}
          onPressOut={() => animateBtn(minusScale, 1)}
          accessibilityLabel="Decrease quantity"
        >
          {({ hovered }: { hovered?: boolean }) => (
            <Animated.View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: hovered && canDec ? colors.raised : colors.surface,
                  borderColor: colors.lineStrong,
                  opacity: canDec ? 1 : 0.38,
                  transform: [{ scale: minusScale }],
                },
              ]}
            >
              <Icon name="minus" size={16} color={colors.ink} strokeWidth={2.2} />
            </Animated.View>
          )}
        </Pressable>

        <View style={styles.readout}>
          <Animated.Text
            style={[
              styles.num,
              { color: colors.ink, transform: [{ scale: numScale }] },
            ]}
          >
            {value}
          </Animated.Text>
          {unitLabel ? (
            <Text style={[styles.unit, { color: colors.muted }]}>{unitLabel}</Text>
          ) : null}
        </View>

        <Pressable
          onPress={inc}
          disabled={!canInc}
          onPressIn={() => animateBtn(plusScale, 0.88)}
          onPressOut={() => animateBtn(plusScale, 1)}
          accessibilityLabel="Increase quantity"
        >
          {({ hovered }: { hovered?: boolean }) => (
            <Animated.View
              style={[
                styles.stepBtn,
                {
                  backgroundColor: hovered && canInc ? colors.brand : colors.brand,
                  borderColor: colors.brand,
                  opacity: canInc ? (hovered ? 0.9 : 1) : 0.38,
                  transform: [{ scale: plusScale }],
                },
              ]}
            >
              <Icon name="plus" size={16} color={colors.brandInk} strokeWidth={2.2} />
            </Animated.View>
          )}
        </Pressable>
      </View>

      {showPresets ? (
        <View style={styles.presets}>
          {[0.5, 1, 1.5, 2].map((p) => {
            const on = Math.abs(value - p) < 0.01;
            return (
              <Pressable
                key={p}
                onPress={() => {
                  hapticSelect();
                  onChange(p);
                }}
                style={[
                  styles.presetPill,
                  {
                    backgroundColor: on ? colors.brandSoft : 'transparent',
                    borderColor: on ? colors.brandText : colors.lineStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    { color: on ? colors.brandText : colors.muted },
                  ]}
                >
                  {p}×
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
    gap: 8,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readout: {
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  num: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontFamily: FONTS.medium,
    fontSize: 10,
    marginTop: 1,
  },
  presets: {
    flexDirection: 'row',
    gap: 6,
  },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  presetText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
