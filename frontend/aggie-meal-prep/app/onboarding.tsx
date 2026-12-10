import React, { useState } from 'react';
import {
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
import { TagPicker } from '@/components/ui/TagPicker';
import { ALLERGY_OPTIONS, DIETARY_OPTIONS } from '@/store/dietary';
import { ActivityLevel, GoalMode, UserProfile } from '@/store/types';
import {
  ACTIVITY_LABELS,
  estimateExpenditure,
  maxSafeWeeklyRate,
  rateWarning,
} from '@/lib/energy';
import { heightFromInput, weightFromInput } from '@/lib/units';
import { Icon, IconName } from '@/components/ui/Icons';
import { RadioOptionCard } from '@/components/ui/RadioOptionCard';
import { FilterChip } from '@/components/ui/FilterChips';

const TOTAL_STEPS = 4;

const SEX_OPTIONS: { id: UserProfile['sex']; label: string }[] = [
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'other', label: 'Prefer not to say' },
];

const ACTIVITY_ORDER: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active'];

/** Reusing the existing icon set rather than adding four one-off glyphs. */
const ACTIVITY_ICONS: Record<ActivityLevel, IconName> = {
  sedentary: 'minus',
  light: 'list',
  moderate: 'target',
  active: 'arrowUp',
};

const GOAL_OPTIONS: {
  id: GoalMode;
  title: string;
  sub: string;
  icon: IconName;
  defaultRate: number;
}[] = [
  {
    id: 'lose',
    title: 'Lose fat',
    sub: 'Eat below expenditure',
    icon: 'arrowDown',
    defaultRate: -1.0,
  },
  {
    id: 'maintain',
    title: 'Maintain weight',
    sub: 'Eat at expenditure',
    icon: 'minus',
    defaultRate: 0,
  },
  {
    id: 'build',
    title: 'Build muscle',
    sub: 'Eat above expenditure',
    icon: 'arrowUp',
    defaultRate: 0.5,
  },
];

export default function OnboardingScreen() {
  const { colors, toggleTheme } = useTheme();
  const { state, completeOnboarding, signOut } = useAppState();
  const router = useRouter();

  // Start on Step 4 ("What's your goal?") or Step 1 — starting at Step 1 makes full onboarding work,
  // and Step 4 is the signature Goal selection screen from MobileLightOnboarding.html.
  const [step, setStep] = useState(1);

  const [error, setError] = useState<string | null>(null);

  // Step 1: About you
  const [fullName, setFullName] = useState(state.profile.fullName);
  const [email, setEmail] = useState(state.profile.email);
  const [age, setAge] = useState(state.profile.age ? String(state.profile.age) : '');

  // Step 2: Body stats
  const [heightFeet, setHeightFeet] = useState(
    state.profile.heightInches ? String(Math.floor(state.profile.heightInches / 12)) : ''
  );
  const [heightIn, setHeightIn] = useState(
    state.profile.heightInches ? String(state.profile.heightInches % 12) : ''
  );
  const [currentLb, setCurrentLb] = useState(
    state.profile.currentWeightLb ? String(state.profile.currentWeightLb) : ''
  );
  const [goalLb, setGoalLb] = useState(
    state.profile.goalWeightLb ? String(state.profile.goalWeightLb) : ''
  );
  const [sex, setSex] = useState<UserProfile['sex']>(state.profile.sex);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(state.profile.activityLevel);

  // Step 3: Dietary & allergies
  const [dietary, setDietary] = useState<string[]>(state.profile.dietaryTags);
  const [allergies, setAllergies] = useState<string[]>(state.profile.allergies);

  // Step 4: Goal & rate
  const [goal, setGoal] = useState<GoalMode>(state.strategy.goal);
  const [rate, setRate] = useState<number>(state.strategy.rate);

  const progressPct = (step / TOTAL_STEPS) * 100;

  // The fastest loss offered is capped at 1 % of body weight a week, so a
  // 130 lb student is not shown a 1.5 lb/wk option that would put them under a
  // 1200 kcal floor. The warning below covers anyone who had a faster rate set
  // already.
  const weightForPacing = weightFromInput(currentLb, 'imperial') ?? state.profile.currentWeightLb;
  const rateCap = maxSafeWeeklyRate(weightForPacing);
  const rateChoices =
    goal === 'lose'
      ? [-0.5, -1.0, -1.5].filter((r) => Math.abs(r) <= rateCap + 0.001)
      : goal === 'build'
        ? [0.25, 0.5, 0.75]
        : [];

  const paceWarning = goal === 'lose' ? rateWarning(rate, weightForPacing) : null;

  const estimate = (() => {
    const heightInches = heightFromInput('imperial', { feet: heightFeet, inches: heightIn });
    const weightLb = weightFromInput(currentLb, 'imperial');
    const parsedAge = parseInt(age, 10);
    if (heightInches === null || weightLb === null || !Number.isFinite(parsedAge)) return null;
    return estimateExpenditure({
      sex,
      age: parsedAge,
      heightInches,
      weightLb,
      activityLevel,
    });
  })();


  /**
   * What is wrong with the current step, or null.
   *
   * Onboarding used to let anyone tap through four empty screens and then
   * substituted the demo profile's name, email, height and weight for whatever
   * was missing — so a user who skipped it became Jordan Ramirez, 5'8", and got
   * targets computed for a body that was not theirs. Every step now has to be
   * answered, and the message says what is missing.
   */
  const stepProblem = (which: number): string | null => {
    if (which === 1) {
      if (fullName.trim().length < 2) return 'Enter your name.';
      const trimmedEmail = email.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) return 'Enter a valid email address.';
      const parsedAge = parseInt(age, 10);
      if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 100) {
        return 'Enter an age between 13 and 100.';
      }
      return null;
    }
    if (which === 2) {
      if (heightFromInput('imperial', { feet: heightFeet, inches: heightIn }) === null) {
        return "Enter a height between 3'0\" and 8'0\".";
      }
      if (weightFromInput(currentLb, 'imperial') === null) {
        return 'Enter your current weight in pounds (50–800).';
      }
      if (weightFromInput(goalLb, 'imperial') === null) {
        return 'Enter a goal weight in pounds (50–800).';
      }
      return null;
    }
    // Step 3 (dietary) is genuinely optional — "no restrictions" is an answer,
    // and TagPicker's None option records it. Step 4 always has a goal selected.
    return null;
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
      return;
    }
    signOut().finally(() => router.replace('/login'));
  };

  const handleNext = () => {
    const problem = stepProblem(step);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);

    if (step < TOTAL_STEPS) {
      setStep(step + 1);
      return;
    }

    // Validated above, so the non-null assertions below hold.
    const heightInches = heightFromInput('imperial', { feet: heightFeet, inches: heightIn })!;
    const currentWeightLb = weightFromInput(currentLb, 'imperial')!;
    const goalWeightLb = weightFromInput(goalLb, 'imperial')!;
    const parsedAge = parseInt(age, 10);

    const trimmedName = fullName.trim();
    completeOnboarding({
      profile: {
        fullName: trimmedName,
        // A username nobody was asked for, derived rather than left blank so
        // the avatar initials and the More header have something to show.
        username:
          trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20) ||
          email.trim().split('@')[0],
        email: email.trim(),
        sex,
        age: parsedAge,
        heightInches,
        startWeightLb: currentWeightLb,
        currentWeightLb,
        goalWeightLb,
        activityLevel,
        dietaryTags: dietary,
        allergies,
      },
      strategy: {
        goal,
        rate: goal === 'maintain' ? 0 : rate,
        // The number the screen promised: Mifflin-St Jeor from what was just
        // entered, times an activity factor. The weekly adaptation corrects it
        // from real logs; this is only where it starts.
        expenditure: estimateExpenditure({
          sex,
          age: parsedAge,
          heightInches,
          weightLb: currentWeightLb,
          activityLevel,
        }),
      },
    });
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.bar}>
          <Pressable
            onPress={handleBack}
            accessibilityLabel="Back"
            style={styles.barBtn}
          >
            <Icon name="chevronLeft" size={20} color={colors.ink} />
          </Pressable>

          <View style={[styles.progressTrack, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${progressPct}%`, backgroundColor: colors.brand },
              ]}
            />
          </View>

          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Switch theme"
            style={styles.barBtn}
          >
            <Icon name="theme" size={18} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.q}>
            <Text style={[styles.eyebrow, { color: colors.brandText }]}>
              Step {step} of {TOTAL_STEPS}
            </Text>

            {step === 1 && (
              <>
                <Text style={[styles.h1, { color: colors.ink }]}>Tell us about you</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  We use this to personalize your AggieMealPrep profile.
                </Text>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>Full name</Text>
                  <TextInput
                    value={fullName}
                    onChangeText={(t) => { setFullName(t); if (error) setError(null); }}
                    placeholder="Jordan Ramirez"
                    placeholderTextColor={colors.muted}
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

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>TAMU email</Text>
                  <TextInput
                    value={email}
                    onChangeText={(t) => { setEmail(t); if (error) setError(null); }}
                    placeholder="netid@tamu.edu"
                    placeholderTextColor={colors.muted}
                    keyboardType="email-address"
                    autoCapitalize="none"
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

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>Age</Text>
                  <TextInput
                    value={age}
                    onChangeText={(t) => { setAge(t); if (error) setError(null); }}
                    keyboardType="number-pad"
                    placeholder="20"
                    placeholderTextColor={colors.muted}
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
              </>
            )}

            {step === 2 && (
              <>
                <Text style={[styles.h1, { color: colors.ink }]}>Your body stats</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  Used to estimate your starting daily expenditure. Adapts weekly from your logs.
                </Text>

                <View style={styles.rowFields}>
                  <View style={[styles.field, styles.flex]}>
                    <Text style={[styles.label, { color: colors.muted }]}>Height (ft)</Text>
                    <TextInput
                      value={heightFeet}
                      onChangeText={(t) => { setHeightFeet(t); if (error) setError(null); }}
                      keyboardType="number-pad"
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
                  <View style={[styles.field, styles.flex]}>
                    <Text style={[styles.label, { color: colors.muted }]}>Height (in)</Text>
                    <TextInput
                      value={heightIn}
                      onChangeText={(t) => { setHeightIn(t); if (error) setError(null); }}
                      keyboardType="number-pad"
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
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>Current weight (lb)</Text>
                  <TextInput
                    value={currentLb}
                    onChangeText={(t) => { setCurrentLb(t); if (error) setError(null); }}
                    keyboardType="decimal-pad"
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

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>Goal weight (lb)</Text>
                  <TextInput
                    value={goalLb}
                    onChangeText={(t) => { setGoalLb(t); if (error) setError(null); }}
                    keyboardType="decimal-pad"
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

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>
                    Sex (for the expenditure formula)
                  </Text>
                  <View style={styles.chipRow}>
                    {SEX_OPTIONS.map((option) => (
                      <FilterChip
                        key={option.id}
                        label={option.label}
                        selected={sex === option.id}
                        onPress={() => setSex(option.id)}
                      />
                    ))}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: colors.muted }]}>How active are you?</Text>
                  {ACTIVITY_ORDER.map((level) => (
                    <RadioOptionCard
                      key={level}
                      title={ACTIVITY_LABELS[level].title}
                      subtitle={ACTIVITY_LABELS[level].sub}
                      icon={ACTIVITY_ICONS[level]}
                      selected={activityLevel === level}
                      onPress={() => setActivityLevel(level)}
                    />
                  ))}
                </View>

                {estimate !== null ? (
                  <Text style={[styles.sub, { color: colors.muted }]}>
                    Starting estimate: about {estimate.toLocaleString()} kcal a day. This is only a
                    starting point — it is re-fitted from your logged weight and intake each week.
                  </Text>
                ) : null}
              </>
            )}

            {step === 3 && (
              <>
                <Text style={[styles.h1, { color: colors.ink }]}>Dietary &amp; allergies</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  We highlight matching dishes at Sbisa, Duncan, and campus restaurants.
                </Text>

                <Text style={[styles.eyebrow, { color: colors.brandText, marginBottom: 10 }]}>
                  Dietary preferences
                </Text>
                <TagPicker
                  options={DIETARY_OPTIONS}
                  selected={dietary}
                  onChange={setDietary}
                  chipBackground={colors.surface}
                  includeNone
                  customPlaceholder="Halal-certified only, no cilantro…"
                  showNotes
                />

                <Text
                  style={[
                    styles.eyebrow,
                    { color: colors.brandText, marginTop: 24, marginBottom: 10 },
                  ]}
                >
                  Allergies
                </Text>
                <TagPicker
                  options={ALLERGY_OPTIONS}
                  selected={allergies}
                  onChange={setAllergies}
                  chipBackground={colors.surface}
                  customPlaceholder="Cinnamon, food dye…"
                />
              </>
            )}

            {step === 4 && (
              <>
                <Text style={[styles.h1, { color: colors.ink }]}>What&apos;s your goal?</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>
                  This sets your calorie target. You can change it any time in Strategy.
                </Text>

                <View style={{ gap: 10 }}>
                  {GOAL_OPTIONS.map((opt) => (
                    <RadioOptionCard
                      key={opt.id}
                      title={opt.title}
                      subtitle={opt.sub}
                      icon={opt.icon}
                      selected={goal === opt.id}
                      onPress={() => {
                        setGoal(opt.id);
                        setRate(opt.defaultRate);
                      }}
                    />
                  ))}
                </View>

                {rateChoices.length > 0 ? (
                  <View style={styles.rateSection}>
                    <Text style={[styles.eyebrow, { color: colors.brandText }]}>Rate</Text>
                    <View style={[styles.chips, { marginTop: 10 }]}>
                      {rateChoices.map((r) => {
                        const label = `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(
                          Math.abs(r) === 0.25 || Math.abs(r) === 0.75 ? 2 : 1
                        )} lb/wk`;
                        return (
                          <FilterChip
                            key={r}
                            label={label}
                            selected={Math.abs(rate - r) < 0.01}
                            onPress={() => setRate(r)}
                          />
                        );
                      })}
                    </View>
                    {paceWarning ? (
                      <Text style={[styles.sub, { color: colors.warn, marginTop: 10 }]}>
                        {paceWarning}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {estimate !== null ? (
                  <Text style={[styles.sub, { color: colors.muted, marginTop: 16 }]}>
                    Based on your answers we will start you at about{' '}
                    {Math.max(1200, estimate + Math.round((goal === 'maintain' ? 0 : rate) * 500))
                      .toLocaleString()}{' '}
                    kcal a day, against an estimated {estimate.toLocaleString()} burned.
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>

        <View style={styles.ctaWrap}>
          {error ? (
            <Text style={[styles.sub, { color: colors.bad, textAlign: 'center' }]}>{error}</Text>
          ) : null}
          <Pressable
            onPress={handleNext}
            style={({ pressed }) => [
              styles.solidBtn,
              {
                backgroundColor: colors.brand,
                opacity: pressed ? 0.88 : 1,
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}
          >
            <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
              {step === TOTAL_STEPS ? 'Continue to Dashboard' : 'Continue'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 24,
  },
  q: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  eyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  h1: {
    fontFamily: FONTS.displayBold,
    fontSize: 30,
    letterSpacing: -0.5,
    marginTop: 8,
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
    marginBottom: 26,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 12,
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
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  optIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optText: {
    flex: 1,
  },
  optTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 16,
  },
  optSub: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    marginTop: 2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
  rateSection: {
    marginTop: 20,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ctaWrap: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  solidBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
});
