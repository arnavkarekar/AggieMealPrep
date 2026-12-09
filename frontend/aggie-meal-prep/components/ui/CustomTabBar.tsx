import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { Icon, IconName } from './Icons';
import { hapticMedium, hapticSelect } from '@/utils/haptics';

interface CustomTabBarProps {
  state: {
    index: number;
    routes: { key: string; name: string }[];
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    navigate: (name: string) => void;
  };
}

interface TabConfig {
  name: string;
  label: string;
  icon: IconName;
}

const LEFT_TABS: TabConfig[] = [
  { name: 'index', label: 'Dashboard', icon: 'dashboard' },
  { name: 'food-log', label: 'Food Log', icon: 'foodLog' },
];

const RIGHT_TABS: TabConfig[] = [
  { name: 'strategy', label: 'Strategy', icon: 'strategy' },
  { name: 'more', label: 'More', icon: 'more' },
];

export function AnimatedTabBarShell({
  activeTabName,
  onSelectTab,
  onPressFab,
  bottomInset = 10,
  standalone = false,
}: {
  activeTabName: string;
  onSelectTab: (name: string) => void;
  onPressFab: () => void;
  bottomInset?: number;
  standalone?: boolean;
}) {
  const { colors } = useTheme();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const pillX = useMemo(() => new Animated.Value(0), []);
  const pillW = useMemo(() => new Animated.Value(0), []);
  const initialized = useRef(false);
  const fabScale = useMemo(() => new Animated.Value(1), []);

  useEffect(() => {
    const target = layouts[activeTabName];
    if (!target) return;
    if (!initialized.current) {
      pillX.setValue(target.x);
      pillW.setValue(target.width);
      initialized.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(pillX, {
        toValue: target.x,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(pillW, {
        toValue: target.width,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [activeTabName, layouts, pillX, pillW]);

  const handleTabLayout = (name: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const curr = prev[name];
      if (curr && Math.abs(curr.x - x) < 0.5 && Math.abs(curr.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [name]: { x, width } };
    });
  };

  const renderTab = (tab: TabConfig) => {
    const isFocused = activeTabName === tab.name;
    const tint = isFocused ? colors.brandText : colors.muted;

    return (
      <Pressable
        key={tab.name}
        onLayout={handleTabLayout(tab.name)}
        accessibilityRole="button"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={tab.label}
        onPress={() => {
          hapticSelect();
          onSelectTab(tab.name);
        }}
        style={({ pressed }) => [
          styles.tab,
          pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] },
        ]}
      >
        <View style={[styles.iconWrap, isFocused && styles.iconWrapActive]}>
          <Icon
            name={tab.icon}
            size={isFocused ? 21 : 19}
            color={tint}
            strokeWidth={isFocused ? 2.4 : 1.7}
          />
        </View>
        <Text
          style={[
            styles.tabLabel,
            {
              color: tint,
              fontFamily: isFocused ? FONTS.bold : FONTS.medium,
              opacity: isFocused ? 1 : 0.72,
            },
          ]}
        >
          {tab.label}
        </Text>
      </Pressable>
    );
  };

  const hasActiveLayout = !!layouts[activeTabName];

  return (
    <View
      style={[
        styles.bar,
        standalone ? styles.barStandalone : styles.barDocked,
        {
          backgroundColor: standalone ? colors.surface : colors.bg,
          borderColor: standalone ? colors.lineStrong : colors.line,
          paddingBottom: standalone ? 10 : bottomInset,
        },
      ]}
    >
      <View style={styles.innerRow}>
        {hasActiveLayout ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeHighlight,
              {
                backgroundColor: colors.brandSoft,
                transform: [{ translateX: pillX }],
                width: pillW,
              },
            ]}
          >
            <View style={[styles.topIndicator, { backgroundColor: colors.brand }]} />
          </Animated.View>
        ) : null}

        {LEFT_TABS.map(renderTab)}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log food"
          onPress={() => {
            hapticMedium();
            onPressFab();
          }}
          onPressIn={() =>
            Animated.spring(fabScale, {
              toValue: 0.9,
              stiffness: 420,
              damping: 22,
              useNativeDriver: true,
            }).start()
          }
          onPressOut={() =>
            Animated.spring(fabScale, {
              toValue: 1,
              stiffness: 340,
              damping: 18,
              useNativeDriver: true,
            }).start()
          }
        >
          <Animated.View
            style={[
              styles.fab,
              { backgroundColor: colors.brand, transform: [{ scale: fabScale }] },
              Platform.select({
                ios: {
                  shadowColor: colors.brand,
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.35,
                  shadowRadius: 10,
                },
                android: { elevation: 5 },
                default: {},
              }),
            ]}
          >
            <Icon name="plus" size={22} color={colors.brandInk} strokeWidth={2.3} />
          </Animated.View>
        </Pressable>

        {RIGHT_TABS.map(renderTab)}
      </View>
    </View>
  );
}

export function CustomTabBar({ state, navigateToTab, navigation }: CustomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const currentRouteName = state.routes[state.index]?.name || 'index';

  return (
    <AnimatedTabBarShell
      activeTabName={currentRouteName}
      bottomInset={Math.max(insets.bottom, 10)}
      onSelectTab={(name) => {
        if (name === currentRouteName) return;
        const targetRoute = state.routes.find((r) => r.name === name);
        if (navigateToTab && targetRoute) {
          navigateToTab(targetRoute.key);
        } else if (navigation) {
          navigation.navigate(name);
        }
      }}
      onPressFab={() => router.push('/add-food')}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  barDocked: {
    borderTopWidth: 1,
  },
  barStandalone: {
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  innerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    position: 'relative',
  },
  activeHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 14,
    alignItems: 'center',
  },
  topIndicator: {
    width: 22,
    height: 3,
    borderRadius: 2,
    marginTop: 0,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 50,
    paddingVertical: 5,
    zIndex: 1,
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    transform: [{ translateY: -1 }],
  },
  tabLabel: {
    fontSize: 10.5,
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
    zIndex: 2,
  },
});
