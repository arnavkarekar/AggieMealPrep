import React from 'react';
import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';

export default function NotFoundScreen() {
  const { colors } = useTheme();

  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <Text style={[styles.title, { color: colors.ink }]}>Screen not found</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          The page you tried to open doesn&apos;t exist.
        </Text>
        <Link href="/(tabs)" style={[styles.linkBtn, { backgroundColor: colors.brand }]}>
          <Text style={[styles.linkText, { color: colors.brandInk }]}>Back to Dashboard</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 22,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    marginTop: 6,
    marginBottom: 20,
  },
  linkBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: RADII.pill,
  },
  linkText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
});
