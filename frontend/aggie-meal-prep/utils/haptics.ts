import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

function webVibrate(ms: number) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore
  }
}

/** Crisp tactile tick matching iOS Switch / picker selection feel */
export function hapticSelect() {
  if (Platform.OS === 'web') {
    webVibrate(8);
    return;
  }
  Haptics.selectionAsync().catch(() => {});
}

/** Light impact for standard button taps, cards, and settings rows */
export function hapticTap() {
  if (Platform.OS === 'web') {
    webVibrate(10);
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Medium impact for primary CTAs and center + FAB */
export function hapticMedium() {
  if (Platform.OS === 'web') {
    webVibrate(14);
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Success notification pulse when logging food or saving */
export function hapticSuccess() {
  if (Platform.OS === 'web') {
    webVibrate(16);
    return;
  }
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
