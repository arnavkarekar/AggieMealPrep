import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { authErrorMessage } from '@/lib/firebase';
import { BrandLockup, Icon } from '@/components/ui/Icons';

export default function LoginScreen() {
  const { colors, toggleTheme } = useTheme();
  const { signIn, signUp, resetPassword, state } = useAppState();
  const router = useRouter();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (mode === 'signup') {
        await signUp(trimmed, password);
        router.replace('/onboarding');
        return;
      }
      await signIn(trimmed, password);
      router.replace(state.hasCompletedOnboarding ? '/(tabs)' : '/onboarding');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await resetPassword(trimmed);
      Alert.alert('Check your email', `A password reset link was sent to ${trimmed}.`);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Switch theme"
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.lineStrong,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Icon name="theme" size={18} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.box}>
            <View style={styles.brandWrap}>
              <BrandLockup />
            </View>

            <Text style={[styles.heading, { color: colors.ink }]}>
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              {mode === 'login'
                ? "Log in to see today's targets."
                : 'Use your email and a password to get started.'}
            </Text>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>Email</Text>
              <TextInput
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  if (error) setError(null);
                }}
                placeholder="you@email.com"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                editable={!busy}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: error ? colors.bad : colors.lineStrong,
                    color: colors.ink,
                  },
                ]}
              />
              {error ? <Text style={[styles.err, { color: colors.bad }]}>{error}</Text> : null}
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>Password</Text>
              <TextInput
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (error) setError(null);
                }}
                placeholder="••••••••"
                placeholderTextColor={colors.muted}
                secureTextEntry
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                editable={!busy}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.lineStrong,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            {mode === 'signup' ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.muted }]}>Confirm password</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={(t) => {
                    setConfirmPassword(t);
                    if (error) setError(null);
                  }}
                  placeholder="••••••••"
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  autoComplete="new-password"
                  editable={!busy}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.lineStrong,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              style={({ pressed }) => [
                styles.solidBtn,
                {
                  backgroundColor: colors.brand,
                  opacity: busy ? 0.7 : pressed ? 0.88 : 1,
                  transform: [{ scale: pressed && !busy ? 0.985 : 1 }],
                },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
                {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
              </Text>
            </Pressable>

            <View style={styles.footRow}>
              {mode === 'login' ? (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>New here? </Text>
                  <Pressable
                    onPress={() => {
                      setMode('signup');
                      setError(null);
                    }}
                  >
                    <Text style={[styles.link, { color: colors.brandText }]}>Create an account</Text>
                  </Pressable>
                  <Text style={[styles.footText, { color: colors.muted }]}> · </Text>
                  <Pressable onPress={handleForgotPassword} disabled={busy}>
                    <Text style={[styles.link, { color: colors.brandText }]}>Forgot password?</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>
                    Already have an account?{' '}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setMode('login');
                      setConfirmPassword('');
                      setError(null);
                    }}
                  >
                    <Text style={[styles.link, { color: colors.brandText }]}>Log in</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingBottom: 40,
  },
  box: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  brandWrap: {
    alignItems: 'center',
    marginBottom: 34,
  },
  heading: {
    fontFamily: FONTS.displayBold,
    fontSize: 30,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 15,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
  },
  field: {
    gap: 6,
    marginBottom: 14,
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  input: {
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  err: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  solidBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  solidBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  footRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 22,
  },
  footText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
  },
  link: {
    fontFamily: FONTS.medium,
    fontSize: 14,
  },
});
