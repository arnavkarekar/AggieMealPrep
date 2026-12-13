import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRootNavigationState,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// Imported per weight, not from the package root: Metro does not tree-shake, so
// a root import would bundle all 32 faces (every weight plus italics) of these
// two families instead of the 7 the app actually uses.
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import 'react-native-reanimated';

import { AppThemeProvider, useTheme } from '@/theme/ThemeContext';
import { AppStateProvider, useAppState } from '@/store/AppContext';
import {
  countScheduledReminders,
  installNotificationHandler,
  scheduleMealReminders,
} from '@/lib/notifications';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  // `initialRouteName` was renamed `anchor` in expo-router 58; the old key
  // still works but logs a deprecation on every bundle.
  anchor: 'login',
};

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // Headings & display — must match FONTS.display* in theme/tokens.ts
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    // Body & UI — must match FONTS.regular/medium/semiBold/bold
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  if (!loaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AppStateProvider>
          <SplashGate />
          <AuthGate />
          <ReminderGate />
          <RootNavigator />
        </AppStateProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}

function SplashGate() {
  const { hydrated, authReady } = useAppState();

  useEffect(() => {
    if (hydrated && authReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [hydrated, authReady]);

  return null;
}

/**
 * Re-arm meal reminders for a user who has them on.
 *
 * The OS keeps scheduled notifications across restarts, so this is usually a
 * no-op. It matters after a reinstall, after the app is restored to a new
 * phone, or when the user turned reminders on in a build that could not
 * schedule them: without it the setting would read "on" with nothing behind it.
 */
function ReminderGate() {
  const { hydrated, state } = useAppState();

  useEffect(() => {
    if (!hydrated || !state.isAuthenticated || !state.profile.mealReminders) return;
    let cancelled = false;
    installNotificationHandler();
    (async () => {
      const already = await countScheduledReminders();
      if (!cancelled && already === 0) await scheduleMealReminders();
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hydrated, state.isAuthenticated, state.profile.mealReminders]);

  return null;
}

function AuthGate() {
  const { hydrated, authReady, pendingOnboarding, state } = useAppState();
  const segments = useSegments();
  const router = useRouter();
  const navigationState = useRootNavigationState();

  useEffect(() => {
    if (!navigationState?.key || !hydrated || !authReady) return;
    const top = segments[0];
    if (!state.isAuthenticated) {
      if (top !== 'login') router.replace('/login');
      return;
    }
    if (pendingOnboarding || !state.hasCompletedOnboarding) {
      if (top !== 'onboarding') router.replace('/onboarding');
      return;
    }
    if (top === 'login' || top === 'onboarding') {
      router.replace('/(tabs)');
    }
  }, [
    hydrated,
    authReady,
    pendingOnboarding,
    state.isAuthenticated,
    state.hasCompletedOnboarding,
    navigationState?.key,
    segments,
    router,
  ]);

  return null;
}

function RootNavigator() {
  const { mode, colors } = useTheme();

  const navTheme = {
    ...(mode === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(mode === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.bg,
      card: colors.surface,
      text: colors.ink,
      border: colors.line,
      primary: colors.brand,
    },
  };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="add-food"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="menus"
          options={{
            headerShown: false,
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="dev" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}
