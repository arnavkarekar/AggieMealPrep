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
import { GoalMode } from '@/store/types';
import { Icon, IconName } from '@/components/ui/Icons';
import { RadioOptionCard } from '@/components/ui/RadioOptionCard';
import { FilterChip } from '@/components/ui/FilterChips';

const TOTAL_STEPS = 4;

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

const DIETARY_OPTIONS = ['None', 'Vegetarian', 'Vegan', 'Halal', 'High Protein', 'Gluten-Free'];
const ALLERGY_OPTIONS = ['Peanuts', 'Tree Nuts', 'Dairy', 'Shellfish', 'Soy', 'Eggs'];

export default function OnboardingScreen() {
  const { colors, toggleTheme } = useTheme();
  const { state, completeOnboarding } = useAppState();
  const router = useRouter();

  // Start on Step 4 ("What's your goal?") or Step 1 — starting at Step 1 makes full onboarding work,
  // and Step 4 is the signature Goal selection screen from MobileLightOnboarding.html.
  const [step, setStep] = useState(1);

  // Step 1: About you
  const [fullName, setFullName] = useState(state.profile.fullName);
  const [email, setEmail] = useState(state.profile.email);
  const [age, setAge] = useState(String(state.profile.age));

  // Step 2: Body stats
  const [heightFeet, setHeightFeet] = useState(String(Math.floor(state.profile.heightInches / 12)));
  const [heightIn, setHeightIn] = useState(String(state.profile.heightInches % 12));
  const [currentLb, setCurrentLb] = useState(String(state.profile.currentWeightLb));
  const [goalLb, setGoalLb] = useState(String(state.profile.goalWeightLb));

  // Step 3: Dietary & allergies
  const [dietary, setDietary] = useState<string[]>(state.profile.dietaryTags);
  const [allergies, setAllergies] = useState<string[]>(state.profile.allergies);

  // Step 4: Goal & rate
  const [goal, setGoal] = useState<GoalMode>(state.strategy.goal);
  const [rate, setRate] = useState<number>(state.strategy.rate);

  const progressPct = (step / TOTAL_STEPS) * 100;

  const rateChoices =
    goal === 'lose'
      ? [-0.5, -1.0, -1.5]
      : goal === 'build'
        ? [0.25, 0.5, 0.75]
        : [];

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/login');
    }
  };

  const toggleTag = (list: string[], setList: (v: string[]) => void, tag: string) => {
    if (tag === 'None') {
      setList([]);
      return;
    }
    setList(list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);
  };

  const handleNext = () => {
    if (step < TOTAL_STEPS) {
      setStep(step + 1);
      return;
    }

    const totalInches =
      (parseInt(heightFeet, 10) || 5) * 12 + (parseInt(heightIn, 10) || 8);
    const parsedWeight = parseFloat(currentLb) || state.profile.currentWeightLb;
    const parsedGoal = parseFloat(goalLb) || state.profile.goalWeightLb;
    const parsedAge = parseInt(age, 10) || 20;

    completeOnboarding({
      profile: {
        fullName: fullName.trim() || 'Jordan Ramirez',
        email: email.trim() || 'jramirez@tamu.edu',
        age: parsedAge,
        heightInches: totalInches,
        currentWeightLb: parsedWeight,
        goalWeightLb: parsedGoal,
        dietaryTags: dietary,
        allergies,
      },
      strategy: {
        goal,
        rate: goal === 'maintain' ? 0 : rate,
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
                    onChangeText={setFullName}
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
                    onChangeText={setEmail}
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
                    onChangeText={setAge}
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
                      onChangeText={setHeightFeet}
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
                      onChangeText={setHeightIn}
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
                    onChangeText={setCurrentLb}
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
                    onChangeText={setGoalLb}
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
                <View style={styles.chips}>
                  {DIETARY_OPTIONS.map((tag) => {
                    const on = tag === 'None' ? dietary.length === 0 : dietary.includes(tag);
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => toggleTag(dietary, setDietary, tag)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: on ? colors.brand : colors.surface,
                            borderColor: on ? colors.brand : colors.lineStrong,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: on ? colors.brandInk : colors.ink },
                          ]}
                        >
                          {tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text
                  style={[
                    styles.eyebrow,
                    { color: colors.brandText, marginTop: 24, marginBottom: 10 },
                  ]}
                >
                  Allergies
                </Text>
                <View style={styles.chips}>
                  {ALLERGY_OPTIONS.map((tag) => {
                    const on = allergies.includes(tag);
                    return (
                      <Pressable
                        key={tag}
                        onPress={() => toggleTag(allergies, setAllergies, tag)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: on ? colors.brand : colors.surface,
                            borderColor: on ? colors.brand : colors.lineStrong,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: on ? colors.brandInk : colors.ink },
                          ]}
                        >
                          {tag}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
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
                  </View>
                ) : null}
              </>
            )}
          </View>
        </ScrollView>

        <View style={styles.ctaWrap}>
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
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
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
