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
import { BrandLockup, Icon } from '@/components/ui/Icons';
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
  const { colors, mode, toggleTheme } = useTheme();
  const { signIn, state } = useAppState();
  const router = useRouter();

  // RN 0.88 types the instance as _TextInputInstance, not the component class.
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [username, setUsername] = useState(state.profile.username || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  const clearError = (field: 'username' | 'password') => {
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const handleLogin = () => {
    const name = username.trim();
    const next: typeof errors = {};
    if (!name) next.username = 'Enter your username.';
    if (!password) next.password = 'Enter your password.';

    if (next.username || next.password) {
      setErrors(next);
      hapticTap();
      return;
    }

    setErrors({});
    hapticMedium();
    signIn(name);
    router.replace('/(tabs)');
  };

  const handleGoogle = () => {
    hapticMedium();
    // TODO: real OAuth. Needs expo-auth-session plus iOS/Android/web client IDs
    // from a Google Cloud project; until then this signs in locally like the
    // password path so the rest of the app stays reachable.
    signIn(state.profile.email || undefined);
    router.replace('/(tabs)');
  };

  const renderField = (
    field: 'username' | 'password',
    props: React.ComponentProps<typeof TextInput>
  ) => {
    const invalid = Boolean(errors[field]);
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
          <Icon
            name={field === 'username' ? 'user' : 'lock'}
            size={18}
            color={invalid ? colors.bad : colors.muted}
          />
          <TextInput
            placeholderTextColor={colors.muted}
            style={[styles.input, { color: colors.ink }]}
            {...props}
          />
          {field === 'password' ? (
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
          ) : null}
        </View>
        {errors[field] ? (
          <Text style={[styles.err, { color: colors.bad }]}>{errors[field]}</Text>
        ) : null}
      </View>
    );
  };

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

            <Text style={[styles.heading, { color: colors.ink }]}>Welcome back</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              Log in to see today&apos;s targets.
            </Text>

            {renderField('username', {
              value: username,
              onChangeText: (t) => {
                setUsername(t);
                clearError('username');
              },
              placeholder: 'Username',
              autoCapitalize: 'none',
              autoCorrect: false,
              autoComplete: 'username',
              textContentType: 'username',
              returnKeyType: 'next',
              onSubmitEditing: () => passwordRef.current?.focus(),
              submitBehavior: 'submit',
              accessibilityLabel: 'Username',
            })}

            {renderField('password', {
              ref: passwordRef,
              value: password,
              onChangeText: (t) => {
                setPassword(t);
                clearError('password');
              },
              placeholder: 'Password',
              secureTextEntry: !showPassword,
              autoCapitalize: 'none',
              autoCorrect: false,
              autoComplete: 'current-password',
              textContentType: 'password',
              returnKeyType: 'go',
              onSubmitEditing: handleLogin,
              accessibilityLabel: 'Password',
            })}

            <Pressable
              onPress={() =>
                Alert.alert(
                  'Reset password',
                  `A password reset link would be sent to the email on ${
                    username.trim() || 'your account'
                  }.`
                )
              }
              style={styles.forgotWrap}
            >
              <Text style={[styles.link, { color: colors.brandText }]}>Forgot password?</Text>
            </Pressable>

            <Pressable
              onPress={handleLogin}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.solidBtn,
                {
                  backgroundColor: colors.brand,
                  opacity: pressed ? 0.88 : 1,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Log in</Text>
            </Pressable>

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
                source={mode === 'dark' ? GOOGLE_BTN.dark : GOOGLE_BTN.light}
                style={styles.googleImg}
                resizeMode="contain"
                accessible={false}
              />
            </Pressable>

            <View style={styles.footRow}>
              <Text style={[styles.footText, { color: colors.muted }]}>New here? </Text>
              <Pressable onPress={() => router.push('/onboarding')}>
                <Text style={[styles.link, { color: colors.brandText }]}>Create an account</Text>
              </Pressable>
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
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    paddingVertical: 2,
    marginBottom: 16,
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
