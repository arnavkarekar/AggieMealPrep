import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { hapticSelect } from '@/utils/haptics';

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function FilterChip({ label, selected, onPress }: FilterChipProps) {
  const { colors } = useTheme();
  const scale = useMemo(() => new Animated.Value(1), []);
  const [activeAnim] = useState(() => new Animated.Value(selected ? 1 : 0));

  useEffect(() => {
    Animated.timing(activeAnim, {
      toValue: selected ? 1 : 0,
      duration: 210,
      useNativeDriver: false,
    }).start();
  }, [selected, activeAnim]);

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.93,
      stiffness: 420,
      damping: 24,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      stiffness: 340,
      damping: 18,
      useNativeDriver: true,
    }).start();
  };

  const bg = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.surface, colors.brand],
  });

  const borderColor = activeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.lineStrong, colors.brand],
  });

  return (
    <Pressable
      onPress={() => {
        hapticSelect();
        onPress();
      }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      {({ hovered }: { hovered?: boolean }) => (
        <Animated.View style={{ transform: [{ scale }] }}>
          <Animated.View
            style={[
              styles.chip,
              {
                backgroundColor: bg,
                borderColor: hovered && !selected ? colors.ink : borderColor,
              },
            ]}
          >
            <Text
              style={[
                styles.text,
                {
                  color: selected ? colors.brandInk : colors.ink,
                  fontFamily: selected ? FONTS.semiBold : FONTS.medium,
                },
              ]}
            >
              {label}
            </Text>
          </Animated.View>
        </Animated.View>
      )}
    </Pressable>
  );
}

interface FilterChipsProps<T extends string> {
  options: readonly T[];
  value: T;
  onChange: (val: T) => void;
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: FilterChipsProps<T>) {
  return (
    <View style={styles.row}>
      {options.map((opt) => (
        <FilterChip
          key={opt}
          label={opt}
          selected={value === opt}
          onPress={() => onChange(opt)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 15,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontSize: 13.5,
  },
});
