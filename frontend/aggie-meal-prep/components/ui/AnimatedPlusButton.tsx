import React, { useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { Icon } from './Icons';
import { hapticSuccess } from '@/utils/haptics';

interface AnimatedPlusButtonProps {
  onPress?: () => void;
}

export function AnimatedPlusButton({ onPress }: AnimatedPlusButtonProps) {
  const { colors } = useTheme();
  const [added, setAdded] = useState(false);
  const scale = useMemo(() => new Animated.Value(1), []);
  const spin = useMemo(() => new Animated.Value(0), []);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlePress = () => {
    hapticSuccess();
    if (timerRef.current) clearTimeout(timerRef.current);
    setAdded(true);

    spin.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 1.22,
          stiffness: 460,
          damping: 16,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          stiffness: 340,
          damping: 18,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(spin, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();

    onPress?.();

    timerRef.current = setTimeout(() => {
      setAdded(false);
    }, 900);
  };

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Pressable onPress={handlePress} hitSlop={8} accessibilityLabel="Quick add item">
      {({ hovered }: { hovered?: boolean }) => (
        <Animated.View
          style={[
            styles.circle,
            {
              backgroundColor: added
                ? colors.good
                : hovered
                  ? colors.brand
                  : colors.sunken,
              transform: [{ scale }, { rotate }],
            },
          ]}
        >
          <Icon
            name={added ? 'check' : 'plus'}
            size={16}
            color={added || hovered ? '#FFFFFF' : colors.ink}
            strokeWidth={2.2}
          />
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
