import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';
import { Icon, IconName } from './Icons';

interface RadioOptionCardProps {
  title: string;
  subtitle: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}

export function RadioOptionCard({
  title,
  subtitle,
  icon,
  selected,
  onPress,
}: RadioOptionCardProps) {
  const { colors } = useTheme();
  const progress = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const pressScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: selected ? 1 : 0,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [selected, progress]);

  const cardBg = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.surface, colors.brandSoft],
  });

  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.lineStrong, colors.brandText],
  });

  const iconBg = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.sunken, colors.brand],
  });

  const dotScale = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.65, 1],
  });

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(pressScale, {
          toValue: 0.985,
          stiffness: 400,
          damping: 26,
          useNativeDriver: true,
        }).start()
      }
      onPressOut={() =>
        Animated.spring(pressScale, {
          toValue: 1,
          stiffness: 340,
          damping: 22,
          useNativeDriver: true,
        }).start()
      }
    >
      {({ hovered }: { hovered?: boolean }) => (
        <Animated.View style={{ transform: [{ scale: pressScale }] }}>
          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: hovered && !selected ? colors.raised : cardBg,
                borderColor,
              },
            ]}
          >
            <Animated.View style={[styles.iconBox, { backgroundColor: iconBg }]}>
              <Icon
                name={icon}
                size={20}
                color={selected ? colors.brandInk : colors.ink}
              />
            </Animated.View>

            <View style={styles.textWrap}>
              <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
              <Text style={[styles.sub, { color: colors.muted }]}>{subtitle}</Text>
            </View>

            <Animated.View style={[styles.radio, { borderColor }]}>
              <Animated.View
                style={[
                  styles.radioDot,
                  {
                    backgroundColor: colors.brandText,
                    opacity: progress,
                    transform: [{ scale: dotScale }],
                  },
                ]}
              />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontFamily: FONTS.semiBold,
    fontSize: 16,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    marginTop: 2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
});
