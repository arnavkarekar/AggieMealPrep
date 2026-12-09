import React, { useRef, useState } from 'react';
import {
  Alert,
  Image,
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
import { BrandLockup, Icon, type IconName } from '@/components/ui/Icons';
import { hapticMedium, hapticSelect, hapticTap } from '@/utils/haptics';

/**
 * Google's pre-approved sign-in button, used unmodified. Their branding
 * guidelines forbid changing the logo's size or colour or rebuilding the
 * button, and the current "G" is a conic-gradient mark that react-native-svg
 * cannot draw anyway — so we ship their asset rather than an imitation.
 * Natural size is 188x44; the aspect ratio must be preserved when scaling.
 */
const GOOGLE_BTN = {
  light: require('@/assets/images/google/signin-light.png'),
  dark: require('@/assets/images/google/signin-dark.png'),
};
const GOOGLE_BTN_ASPECT = 188 / 44;
const GOOGLE_BTN_HEIGHT = 48;

export default function LoginScreen() {
  const { colors, mode: themeMode, toggleTheme } = useTheme();
  const { signIn, signUp, resetPassword, state } = useAppState();
  const router = useRouter();

  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid email address.');
      hapticTap();
      return;
    }
    if (!password) {
      setError('Enter your password.');
      hapticTap();
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      hapticTap();
      return;
    }
    setError(null);
    setBusy(true);
    hapticMedium();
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
      hapticTap();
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

  const handleGoogle = () => {
    hapticMedium();
    Alert.alert(
      'Google sign-in',
      'Google sign-in is not connected yet. Use your email and password.'
    );
  };

  const renderField = (
    icon: IconName,
    props: React.ComponentProps<typeof TextInput>,
    trailing?: React.ReactNode
  ) => (
    <View style={styles.field}>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.bad : colors.lineStrong,
          },
        ]}
      >
        <Icon name={icon} size={18} color={error ? colors.bad : colors.muted} />
        <TextInput
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink }]}
          editable={!busy}
          {...props}
        />
        {trailing}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              hapticTap();
              toggleTheme();
            }}
            accessibilityRole="button"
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
          showsVerticalScrollIndicator={false}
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

            {renderField('user', {
              value: email,
              onChangeText: (t) => {
                setEmail(t);
                if (error) setError(null);
              },
              placeholder: 'you@email.com',
              keyboardType: 'email-address',
              autoCapitalize: 'none',
              autoCorrect: false,
              autoComplete: 'email',
              textContentType: 'emailAddress',
              returnKeyType: 'next',
              onSubmitEditing: () => passwordRef.current?.focus(),
              submitBehavior: 'submit',
              accessibilityLabel: 'Email',
            })}

            {error ? <Text style={[styles.err, { color: colors.bad }]}>{error}</Text> : null}

            {renderField(
              'lock',
              {
                ref: passwordRef,
                value: password,
                onChangeText: (t) => {
                  setPassword(t);
                  if (error) setError(null);
                },
                placeholder: 'Password',
                secureTextEntry: !showPassword,
                autoCapitalize: 'none',
                autoCorrect: false,
                autoComplete: mode === 'login' ? 'current-password' : 'new-password',
                textContentType: mode === 'login' ? 'password' : 'newPassword',
                returnKeyType: mode === 'signup' ? 'next' : 'go',
                onSubmitEditing: mode === 'login' ? handleSubmit : undefined,
                accessibilityLabel: 'Password',
              },
              <Pressable
                onPress={() => {
                  hapticSelect();
                  setShowPassword((v) => !v);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={colors.muted} />
              </Pressable>
            )}

            {mode === 'signup'
              ? renderField('lock', {
                  value: confirmPassword,
                  onChangeText: (t) => {
                    setConfirmPassword(t);
                    if (error) setError(null);
                  },
                  placeholder: 'Confirm password',
                  secureTextEntry: !showPassword,
                  autoCapitalize: 'none',
                  autoCorrect: false,
                  autoComplete: 'new-password',
                  textContentType: 'newPassword',
                  returnKeyType: 'go',
                  onSubmitEditing: handleSubmit,
                  accessibilityLabel: 'Confirm password',
                })
              : null}

            {mode === 'login' ? (
              <Pressable onPress={handleForgotPassword} disabled={busy} style={styles.forgotWrap}>
                <Text style={[styles.link, { color: colors.brandText }]}>Forgot password?</Text>
              </Pressable>
            ) : (
              <View style={styles.forgotSpacer} />
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              accessibilityRole="button"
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

            {mode === 'login' ? (
              <>
                <View style={styles.orRow}>
                  <View style={[styles.orLine, { backgroundColor: colors.lineStrong }]} />
                  <Text style={[styles.orText, { color: colors.muted }]}>or</Text>
                  <View style={[styles.orLine, { backgroundColor: colors.lineStrong }]} />
                </View>

                <Pressable
                  onPress={handleGoogle}
                  accessibilityRole="button"
                  accessibilityLabel="Sign in with Google"
                  style={({ pressed }) => [styles.googleBtn, { opacity: pressed ? 0.85 : 1 }]}
                >
                  <Image
                    source={themeMode === 'dark' ? GOOGLE_BTN.dark : GOOGLE_BTN.light}
                    style={styles.googleImg}
                    resizeMode="contain"
                    accessible={false}
                  />
                </Pressable>
              </>
            ) : null}

            <View style={styles.footRow}>
              {mode === 'login' ? (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>New here? </Text>
                  <Pressable
                    onPress={() => {
                      hapticTap();
                      setMode('signup');
                      setError(null);
                    }}
                  >
                    <Text style={[styles.link, { color: colors.brandText }]}>Create an account</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>
                    Already have an account?{' '}
                  </Text>
                  <Pressable
                    onPress={() => {
                      hapticTap();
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
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  err: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    marginTop: -8,
    marginBottom: 10,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
    marginBottom: 16,
  },
  forgotSpacer: {
    height: 8,
  },
  solidBtn: {
    minHeight: 50,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 20,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  orText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  googleBtn: {
    alignSelf: 'center',
  },
  googleImg: {
    height: GOOGLE_BTN_HEIGHT,
    width: GOOGLE_BTN_HEIGHT * GOOGLE_BTN_ASPECT,
  },
  footRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 26,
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
