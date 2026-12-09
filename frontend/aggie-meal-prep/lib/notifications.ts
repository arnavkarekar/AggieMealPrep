/**
 * Meal reminders.
 *
 * Three local notifications a day, scheduled on the device. No push service and
 * no server: the whole point is "nudge me at breakfast, lunch and dinner", the
 * device knows the time, and a push pipeline for that would mean shipping the
 * user's meal schedule somewhere it does not need to go.
 *
 * Expo SDK 58 specifics worth knowing before changing this file:
 *  - A trigger object must carry a `type` from `SchedulableTriggerInputTypes`.
 *    The older `{ hour, minute, repeats: true }` shape is gone.
 *  - On Android 13+ the permission prompt does not appear until a channel
 *    exists, so the channel is created before permission is requested.
 *  - Local notifications still work in Expo Go; only remote push needs a
 *    development build.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'meal-reminders';

/** Stable identifiers, so re-scheduling replaces rather than duplicates. */
const IDENTIFIER_PREFIX = 'aggiemealprep.meal.';

export interface MealReminder {
  key: 'breakfast' | 'lunch' | 'dinner';
  hour: number;
  minute: number;
  title: string;
  body: string;
}

/**
 * Defaults chosen around a class day rather than a clock: dining halls open
 * early, lunch is between the 11:30 and 1:50 blocks, and dinner is after most
 * afternoon labs let out.
 */
export const DEFAULT_MEAL_REMINDERS: MealReminder[] = [
  {
    key: 'breakfast',
    hour: 8,
    minute: 30,
    title: 'Log breakfast',
    body: 'Start the day on target — a few taps now keeps tonight simple.',
  },
  {
    key: 'lunch',
    hour: 12,
    minute: 30,
    title: 'Log lunch',
    body: "Whatever you ate, log it. Today's protein is easier to hit before 2pm.",
  },
  {
    key: 'dinner',
    hour: 18,
    minute: 30,
    title: 'Log dinner',
    body: 'Close out the day: see what is left of your calories and protein.',
  },
];

let handlerInstalled = false;

/**
 * Tell the OS what to do when a reminder fires while the app is foregrounded.
 * Called once, lazily, rather than at module load: installing a handler is a
 * side effect, and a module that imports this for its types should not get one.
 */
export function installNotificationHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Meal reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
    // No vibration or light: a reminder to log lunch does not warrant either,
    // and an importance above DEFAULT would make it a heads-up notification.
    vibrationPattern: undefined,
  });
}

export type PermissionOutcome = 'granted' | 'denied' | 'unsupported';

/**
 * Ask for permission, creating the Android channel first.
 *
 * Returns 'denied' rather than throwing when the user says no: declining a
 * reminder is a normal answer, not an error, and the caller's job is to put the
 * toggle back rather than show a failure.
 */
export async function requestReminderPermission(): Promise<PermissionOutcome> {
  if (Platform.OS === 'web') return 'unsupported';
  try {
    await ensureAndroidChannel();
    const existing = await Notifications.getPermissionsAsync();
    const alreadyGranted =
      existing.granted ||
      existing.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    if (alreadyGranted) return 'granted';

    const asked = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: false },
    });
    const granted =
      asked.granted || asked.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
    return granted ? 'granted' : 'denied';
  } catch {
    // A simulator without notification support, or a web build: treat as
    // unsupported so the UI explains rather than blaming the user.
    return 'unsupported';
  }
}

/** Remove every reminder this module owns, leaving anything else alone. */
export async function cancelMealReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((request) => request.identifier.startsWith(IDENTIFIER_PREFIX))
        .map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier))
    );
  } catch {
    // Nothing to do: if the list cannot be read there is nothing to cancel.
  }
}

/**
 * Schedule the day's reminders, replacing any already set.
 *
 * Returns the number scheduled so the caller can tell "on" from "asked for but
 * the OS refused". Cancels first: identifiers are stable, but a changed time
 * would otherwise leave the old trigger in place on some platforms.
 */
export async function scheduleMealReminders(
  reminders: MealReminder[] = DEFAULT_MEAL_REMINDERS
): Promise<number> {
  if (Platform.OS === 'web') return 0;
  installNotificationHandler();
  await ensureAndroidChannel();
  await cancelMealReminders();

  let scheduled = 0;
  for (const reminder of reminders) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `${IDENTIFIER_PREFIX}${reminder.key}`,
        content: {
          title: reminder.title,
          body: reminder.body,
          sound: false,
          data: { route: '/add-food', meal: reminder.key },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: reminder.hour,
          minute: reminder.minute,
          channelId: CHANNEL_ID,
        },
      });
      scheduled += 1;
    } catch {
      // One bad trigger should not cost the other two meals.
    }
  }
  return scheduled;
}

/** Turn reminders on or off, handling permission. Returns what actually happened. */
export async function setMealRemindersEnabled(
  enabled: boolean,
  reminders?: MealReminder[]
): Promise<{ enabled: boolean; outcome: PermissionOutcome | 'off' }> {
  if (!enabled) {
    await cancelMealReminders();
    return { enabled: false, outcome: 'off' };
  }
  const outcome = await requestReminderPermission();
  if (outcome !== 'granted') return { enabled: false, outcome };
  const count = await scheduleMealReminders(reminders);
  return { enabled: count > 0, outcome: count > 0 ? 'granted' : 'unsupported' };
}

/** How many of this module's reminders the OS currently holds. For the dev screen. */
export async function countScheduledReminders(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return scheduled.filter((r) => r.identifier.startsWith(IDENTIFIER_PREFIX)).length;
  } catch {
    return 0;
  }
}
