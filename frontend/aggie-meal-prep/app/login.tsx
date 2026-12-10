import * as AppleAuthentication from 'expo-apple-authentication';
import React, { useCallback, useRef, useState } from 'react';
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
import {
  authErrorMessage,
  isAuthCancellation,
  sendVerificationEmail,
} from '@/lib/firebase';
import {
  completePendingLink,
  useAppleSignIn,
  useGoogleSignIn,
  type SocialSignInResult,
} from '@/lib/oauth';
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
const GOOGLE_BTN_WIDTH = GOOGLE_BTN_HEIGHT * GOOGLE_BTN_ASPECT;

/**
 * One labelled text field.
 *
 * This is a component and not the render helper it used to be. The helper
 * closed over `passwordRef` and built the `onSubmitEditing` prop inside the
 * screen's own render, which React Compiler reads as touching a ref during
 * render and rejects — correctly, since a helper call is not a component
 * boundary and nothing about it is memoisable. As a real component the same
 * closure is just a prop, and the field re-renders only when its own props
 * change.
 */
interface AuthFieldProps extends React.ComponentProps<typeof TextInput> {
  icon: IconName;
  /** Paints the border and icon in the error colour. */
  invalid?: boolean;
  /** Rendered inside the field, after the input — the show/hide eye. */
  trailing?: React.ReactNode;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
}

function AuthField({ icon, invalid = false, trailing, inputRef, ...props }: AuthFieldProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surface,
            borderColor: invalid ? colors.bad : colors.lineStrong,
          },
        ]}
      >
        <Icon name={icon} size={18} color={invalid ? colors.bad : colors.muted} />
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink }]}
          {...props}
        />
        {trailing}
      </View>
    </View>
  );
}

/** `login` and `signup` are the two forms; `link` is the account-merge detour. */
type Mode = 'login' | 'signup' | 'link';

export default function LoginScreen() {
  const { colors, mode: themeMode, toggleTheme } = useTheme();
  const { signIn, signUp, resetPassword, state } = useAppState();
  const router = useRouter();

  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const google = useGoogleSignIn();
  const apple = useAppleSignIn();

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const working = busy || google.inProgress || apple.inProgress;

  const goOnward = useCallback(() => {
    router.replace(state.hasCompletedOnboarding ? '/(tabs)' : '/onboarding');
  }, [router, state.hasCompletedOnboarding]);

  /**
   * Act on whatever the provider came back with.
   *
   * `cancelled` deliberately says nothing: the user closed the sheet, and an
   * error line for that reads like a malfunction.
   */
  const handleSocialResult = useCallback(
    (result: SocialSignInResult) => {
      switch (result.status) {
        case 'signed-in':
        case 'linked':
          goOnward();
          return;
        case 'cancelled':
          return;
        case 'unavailable':
          setError(result.message);
          return;
        case 'needs-password':
          // One person, one account: they already have a password here, so
          // collect it and attach the provider to the account they own rather
          // than opening a second, empty one.
          setMode('link');
          setEmail(result.email);
          setPassword('');
          setError(null);
          setNotice(result.message);
          return;
      }
    },
    [goOnward]
  );

  const runSocial = useCallback(
    async (attempt: () => Promise<SocialSignInResult>) => {
      setError(null);
      setNotice(null);
      hapticMedium();
      try {
        handleSocialResult(await attempt());
      } catch (err) {
        if (!isAuthCancellation(err)) setError(authErrorMessage(err));
      }
    },
    [handleSocialResult]
  );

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
      if (mode === 'link') {
        await completePendingLink(trimmed, password);
        setNotice(null);
        goOnward();
        return;
      }
      if (mode === 'signup') {
        await signUp(trimmed, password);
        // Ask Firebase to send the confirmation link now, while we know the
        // address is fresh in the user's mind. A failure here must not undo a
        // successful sign-up, so it only ever becomes a notice.
        try {
          await sendVerificationEmail();
          setNotice(`We sent a confirmation link to ${trimmed}.`);
        } catch {
          setNotice('Account created. We could not send the confirmation email — try again later.');
        }
        router.replace('/onboarding');
        return;
      }
      await signIn(trimmed, password);
      goOnward();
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

  const switchMode = (next: Mode) => {
    hapticTap();
    setMode(next);
    setConfirmPassword('');
    setError(null);
    setNotice(null);
  };

  const headings: Record<Mode, { title: string; sub: string }> = {
    login: { title: 'Welcome back', sub: "Log in to see today's targets." },
    signup: {
      title: 'Create your account',
      sub: 'Use your email and a password to get started.',
    },
    link: {
      title: 'Connect your accounts',
      sub: 'Enter the password you already use, once.',
    },
  };
  const submitLabel: Record<Mode, string> = {
    login: 'Log in',
    signup: 'Create account',
    link: 'Connect accounts',
  };

  // Social sign-in belongs on the way *in*, not halfway through creating an
  // account or confirming a password.
  const showSocial = mode === 'login' && (google.available || apple.available);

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

            <Text style={[styles.heading, { color: colors.ink }]}>{headings[mode].title}</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>{headings[mode].sub}</Text>

            {notice ? (
              <Text style={[styles.notice, { color: colors.brandText }]}>{notice}</Text>
            ) : null}

            <AuthField
              icon="user"
              invalid={!!error}
              editable={!working && mode !== 'link'}
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (error) setError(null);
              }}
              placeholder="you@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              submitBehavior="submit"
              accessibilityLabel="Email"
            />

            {error ? <Text style={[styles.err, { color: colors.bad }]}>{error}</Text> : null}

            <AuthField
              icon="lock"
              invalid={!!error}
              editable={!working}
              inputRef={passwordRef}
              value={password}
              onChangeText={(t) => {
                setPassword(t);
                if (error) setError(null);
              }}
              placeholder="Password"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              returnKeyType={mode === 'signup' ? 'next' : 'go'}
              onSubmitEditing={mode === 'signup' ? undefined : handleSubmit}
              accessibilityLabel="Password"
              trailing={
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
              }
            />

            {mode === 'signup' ? (
              <AuthField
                icon="lock"
                invalid={!!error}
                editable={!working}
                value={confirmPassword}
                onChangeText={(t) => {
                  setConfirmPassword(t);
                  if (error) setError(null);
                }}
                placeholder="Confirm password"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
                accessibilityLabel="Confirm password"
              />
            ) : null}

            {mode === 'signup' ? (
              <View style={styles.forgotSpacer} />
            ) : (
              <Pressable onPress={handleForgotPassword} disabled={working} style={styles.forgotWrap}>
                <Text style={[styles.link, { color: colors.brandText }]}>Forgot password?</Text>
              </Pressable>
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={working}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.solidBtn,
                {
                  backgroundColor: colors.brand,
                  opacity: working ? 0.7 : pressed ? 0.88 : 1,
                  transform: [{ scale: pressed && !working ? 0.985 : 1 }],
                },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
                {working ? 'Please wait…' : submitLabel[mode]}
              </Text>
            </Pressable>

            {showSocial ? (
              <>
                <View style={styles.orRow}>
                  <View style={[styles.orLine, { backgroundColor: colors.lineStrong }]} />
                  <Text style={[styles.orText, { color: colors.muted }]}>or</Text>
                  <View style={[styles.orLine, { backgroundColor: colors.lineStrong }]} />
                </View>

                <View style={styles.socialStack}>
                  {google.available ? (
                    <Pressable
                      onPress={() => runSocial(google.signIn)}
                      disabled={working}
                      accessibilityRole="button"
                      accessibilityLabel="Sign in with Google"
                      style={({ pressed }) => [
                        styles.googleBtn,
                        { opacity: working ? 0.6 : pressed ? 0.85 : 1 },
                      ]}
                    >
                      <Image
                        source={themeMode === 'dark' ? GOOGLE_BTN.dark : GOOGLE_BTN.light}
                        style={styles.googleImg}
                        resizeMode="contain"
                        accessible={false}
                      />
                    </Pressable>
                  ) : null}

                  {/*
                    Apple's own button component, for the same reason Google's
                    asset is used above: the Human Interface Guidelines fix the
                    mark, the wording and the corner radius, and an imitation
                    is grounds for review rejection. It is also why Apple
                    sign-in has to be offered at all once Google is — see
                    docs/AUTH.md.
                  */}
                  {apple.available ? (
                    <AppleAuthentication.AppleAuthenticationButton
                      buttonType={
                        AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
                      }
                      buttonStyle={
                        themeMode === 'dark'
                          ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                          : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                      }
                      cornerRadius={RADII.pill}
                      style={styles.appleBtn}
                      onPress={() => runSocial(apple.signIn)}
                    />
                  ) : null}
                </View>
              </>
            ) : null}

            <View style={styles.footRow}>
              {mode === 'login' ? (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>New here? </Text>
                  <Pressable onPress={() => switchMode('signup')}>
                    <Text style={[styles.link, { color: colors.brandText }]}>Create an account</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.footText, { color: colors.muted }]}>
                    {mode === 'link' ? 'Rather not? ' : 'Already have an account? '}
                  </Text>
                  <Pressable onPress={() => switchMode('login')}>
                    <Text style={[styles.link, { color: colors.brandText }]}>
                      {mode === 'link' ? 'Go back' : 'Log in'}
                    </Text>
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
  notice: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    textAlign: 'center',
    marginTop: -18,
    marginBottom: 20,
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
  socialStack: {
    alignItems: 'center',
    gap: 12,
  },
  googleBtn: {
    alignSelf: 'center',
  },
  googleImg: {
    height: GOOGLE_BTN_HEIGHT,
    width: GOOGLE_BTN_WIDTH,
  },
  appleBtn: {
    height: GOOGLE_BTN_HEIGHT,
    width: GOOGLE_BTN_WIDTH,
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
