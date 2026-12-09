import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { useAppState } from '@/store/AppContext';
import { hapticPullTrigger, hapticSuccess } from '@/utils/haptics';

/**
 * Minimum time the spinner stays on screen once a pull has triggered.
 *
 * Re-reading AsyncStorage takes a few milliseconds, so without a floor the
 * native circle would appear and vanish in the same frame — it reads as a
 * glitch rather than a refresh. 650ms is long enough for the indicator to
 * complete its spin-up and be understood as deliberate, short enough that it
 * never feels like waiting.
 */
const MIN_SPINNER_MS = 650;

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

interface Options {
  /**
   * Extra work to run alongside the store reload — e.g. clearing a screen's
   * local filter state. May be async; its rejection is surfaced like any other.
   */
  onRefresh?: () => void | Promise<void>;
  /**
   * Pushes the indicator down, for screens whose scroll content starts under
   * a translucent header. Android only honours this reliably.
   */
  progressViewOffset?: number;
}

/**
 * Pull-to-refresh wired to the persisted store, with the haptic and spinner
 * behaviour of a native app:
 *
 * - a rigid impact the instant the gesture crosses its threshold,
 * - the platform's own circular indicator, tinted to the current theme,
 * - a success pulse when fresh data lands.
 *
 * Returns the element to hand to a vertical `ScrollView`'s `refreshControl`
 * prop, plus `refreshing` for screens that want to dim content while it runs.
 *
 * Note: `RefreshControl` is a no-op stub in react-native-web, so the gesture
 * is native-only. Nothing breaks on web; there is simply no pull affordance.
 */
export function usePullToRefresh(options: Options = {}) {
  const { onRefresh, progressViewOffset } = options;
  const { colors } = useTheme();
  const { refresh } = useAppState();
  const [refreshing, setRefreshing] = useState(false);

  // RefreshControl is a controlled component: if we setState after the screen
  // unmounts mid-refresh, React warns and the update is wasted.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    // Fires before any awaiting, so the tap-back lands with the gesture
    // rather than with the data.
    hapticPullTrigger();
    setRefreshing(true);

    const startedAt = Date.now();
    let succeeded = true;
    try {
      await Promise.all([refresh(), onRefresh?.()]);
    } catch {
      // A failed reload leaves the last-known state on screen, which is the
      // right outcome for a refresh; swallow it but skip the success pulse so
      // the haptics do not claim something happened that did not.
      succeeded = false;
    }

    const elapsed = Date.now() - startedAt;
    if (elapsed < MIN_SPINNER_MS) {
      await wait(MIN_SPINNER_MS - elapsed);
    }

    if (!mounted.current) return;
    setRefreshing(false);
    if (succeeded) hapticSuccess();
  }, [refresh, onRefresh]);

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={handleRefresh}
      // iOS: colours the stroke of the native spinner.
      tintColor={colors.brand}
      // Android: the material circle's arc colour and the disc behind it.
      colors={[colors.brand]}
      progressBackgroundColor={colors.surface}
      progressViewOffset={progressViewOffset}
    />
  );

  return { refreshControl, refreshing };
}
