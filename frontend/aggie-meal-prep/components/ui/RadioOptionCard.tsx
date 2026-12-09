import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { Icon, IconName } from './Icons';
import { hapticSelect } from '@/utils/haptics';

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
  const { colors, mode } = useTheme();
  const [progress] = useState(() => new Animated.Value(selected ? 1 : 0));
  const pressScale = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: selected ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [selected, progress]);

  const borderColor = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.lineStrong, colors.brand],
  });

  const accentHeight = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 28],
  });

  const unselectedOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const iconScale = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 1.06, 1],
  });

  const radioFillScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  return (
    <Pressable
      onPress={() => {
        hapticSelect();
        onPress();
      }}
      onPressIn={() =>
        Animated.timing(pressScale, {
          toValue: 0.985,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start()
      }
      onPressOut={() =>
        Animated.timing(pressScale, {
          toValue: 1,
          duration: 160,
          easing: Easing.out(Easing.cubic),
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
                backgroundColor: colors.surface,
                borderColor: hovered && !selected ? colors.muted : borderColor,
              },
              mode === 'light' && styles.lightShadow,
            ]}
          >
            {/* Smooth crossfading selection tint overlay */}
            <Animated.View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                styles.tintOverlay,
                {
                  backgroundColor: colors.brandSoft,
                  opacity: progress,
                },
              ]}
            />

            {/* Subtle left accent bar that grows vertically */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.leftBar,
                {
                  backgroundColor: colors.brand,
                  height: accentHeight,
                  opacity: progress,
                },
              ]}
            />

            {/* Dual-layer icon container for buttery crossfade (no snap!) */}
            <Animated.View
              style={[
                styles.iconWrap,
                { backgroundColor: colors.sunken, transform: [{ scale: iconScale }] },
              ]}
            >
              <Animated.View style={[styles.iconLayer, { opacity: unselectedOpacity }]}>
                <Icon name={icon} size={20} color={colors.muted} />
              </Animated.View>
              <Animated.View
                style={[
                  styles.iconLayer,
                  styles.iconLayerActive,
                  { backgroundColor: colors.brand, opacity: progress },
                ]}
              >
                <Icon name={icon} size={20} color={colors.brandInk} />
              </Animated.View>
            </Animated.View>

            <View style={styles.textWrap}>
              <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
              <Text style={[styles.sub, { color: colors.muted }]}>{subtitle}</Text>
            </View>

            {/* Clean iOS-style filled radio circle with smooth scale & fade */}
            <Animated.View style={[styles.radioRing, { borderColor }]}>
              <Animated.View
                style={[
                  styles.radioFilled,
                  {
                    backgroundColor: colors.brand,
                    opacity: progress,
                    transform: [{ scale: radioFillScale }],
                  },
                ]}
              >
                <View style={[styles.radioCenterDot, { backgroundColor: colors.brandInk }]} />
              </Animated.View>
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
    paddingVertical: 15,
    paddingHorizontal: 16,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  lightShadow: Platform.select({
    ios: {
      shadowColor: '#111111',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  }),
  tintOverlay: {
    borderRadius: RADII.lg,
  },
  leftBar: {
    position: 'absolute',
    left: 0,
    width: 3.5,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 13,
    overflow: 'hidden',
    position: 'relative',
  },
  iconLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayerActive: {
    borderRadius: 13,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontFamily: FONTS.semiBold,
    fontSize: 15.5,
    letterSpacing: -0.2,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    marginTop: 2,
  },
  radioRing: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  radioFilled: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCenterDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
