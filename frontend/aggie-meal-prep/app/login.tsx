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
import { BrandLockup, Icon } from '@/components/ui/Icons';

export default function LoginScreen() {
  const { colors, toggleTheme } = useTheme();
  const { signIn, state } = useAppState();
  const router = useRouter();

  const [email, setEmail] = useState(state.profile.email || 'jramirez@tamu.edu');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Enter a valid TAMU email address.');
      return;
    }
    setError(null);
    signIn(trimmed);
    router.replace('/(tabs)');
  };

  const handleNetId = () => {
    setError(null);
    signIn(email.trim() || 'jramirez@tamu.edu');
    router.replace('/(tabs)');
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

            <Text style={[styles.heading, { color: colors.ink }]}>Welcome back</Text>
            <Text style={[styles.sub, { color: colors.muted }]}>
              Log in to see today&apos;s targets.
            </Text>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>TAMU email</Text>
              <TextInput
                value={email}
                onChangeText={(t) => {
                  setEmail(t);
                  if (error) setError(null);
                }}
                placeholder="netid@tamu.edu"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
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
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.muted}
                secureTextEntry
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

            <Pressable
              onPress={handleLogin}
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
              onPress={handleNetId}
              style={({ pressed }) => [
                styles.lineBtn,
                {
                  borderColor: colors.lineStrong,
                  backgroundColor: pressed ? colors.raised : 'transparent',
                },
              ]}
            >
              <Text style={[styles.lineBtnText, { color: colors.ink }]}>
                Continue with TAMU NetID
              </Text>
            </Pressable>

            <View style={styles.footRow}>
              <Text style={[styles.footText, { color: colors.muted }]}>New here? </Text>
              <Pressable onPress={() => router.push('/onboarding')}>
                <Text style={[styles.link, { color: colors.brandText }]}>Create an account</Text>
              </Pressable>
              <Text style={[styles.footText, { color: colors.muted }]}> · </Text>
              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Reset password',
                    `A password reset link would be sent to ${email || 'your TAMU email'}.`
                  )
                }
              >
                <Text style={[styles.link, { color: colors.brandText }]}>Forgot password?</Text>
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
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 16,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  orText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  lineBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineBtnText: {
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
