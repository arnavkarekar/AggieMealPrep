import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SyncBanner } from '@/components/ui/SyncBanner';
import { Card } from '@/components/ui/Card';
import { CalorieGauge } from '@/components/ui/CalorieGauge';
import { MacroBars } from '@/components/ui/MacroBars';
import { MealSpendStrip } from '@/components/ui/MealSpendStrip';
import { WeightChart } from '@/components/ui/WeightChart';
import { GoalProgressCard } from '@/components/ui/GoalProgressCard';
import { Icon } from '@/components/ui/Icons';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { weightForDisplay, weightFromInput, weightUnitLabel } from '@/lib/units';

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { state, plan, todayTotals, logWeighIn } = useAppState();
  const { refreshControl } = usePullToRefresh();
  const router = useRouter();
  const [weighModalOpen, setWeighModalOpen] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);

  // The header used to carry a hardcoded date from the design mockup, which
  // read as stale the moment anyone used the app on a different day.
  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
    []
  );

  const todayEntryCount =
    (state.logDays.find((d) => d.today) || state.logDays[0])?.items.length ?? 0;

  const units = state.profile.units;
  const unitLabel = weightUnitLabel(units);

  const openWeighModal = () => {
    setWeightInput(String(weightForDisplay(state.profile.currentWeightLb, units)));
    setWeightError(null);
    setWeighModalOpen(true);
  };

  const handleSaveWeight = () => {
    const asLb = weightFromInput(weightInput, units);
    if (asLb === null) {
      // Silently doing nothing on a bad value left the user tapping Save with
      // no idea why the sheet would not close.
      setWeightError(
        units === 'metric' ? 'Enter a weight in kg (23–363).' : 'Enter a weight in lb (50–800).'
      );
      return;
    }
    logWeighIn(asLb);
    setWeightError(null);
    setWeighModalOpen(false);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <ScreenHeader eyebrow={todayLabel} title="Dashboard" />

        <SyncBanner />

        <View style={styles.body}>
          <Card>
            <View style={styles.secHead}>
              <Text style={[styles.secTitle, { color: colors.ink }]}>Today</Text>
            </View>
            <CalorieGauge eaten={todayTotals.kcal} target={plan.target} />
            <MacroBars
              p={todayTotals.p}
              pGoal={plan.protein}
              c={todayTotals.c}
              cGoal={plan.carbs}
              f={todayTotals.f}
              fGoal={plan.fat}
            />
            <MealSpendStrip
              spend={todayTotals.spend}
              mealCount={todayEntryCount}
              onPress={() => router.navigate('/(tabs)/food-log')}
            />
          </Card>

          {/* The question a student actually has at 11:40 is "what is Sbisa
              serving?", which search cannot answer unless you already know. */}
          <Pressable
            onPress={() => router.push('/menus')}
            style={({ pressed }) => [
              styles.menusBtn,
              {
                backgroundColor: pressed ? colors.brandSoft : colors.surface,
                borderColor: colors.lineStrong,
              },
            ]}
          >
            <View style={styles.menusBtnText}>
              <Text style={[styles.menusTitle, { color: colors.ink }]}>
                What&apos;s on the menu today
              </Text>
              <Text style={[styles.menusSub, { color: colors.muted }]}>
                Browse the halls by meal and station
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={colors.muted} />
          </Pressable>

          <Card>
            <WeightChart
              seriesByRange={state.weightSeries}
              units={units}
              onPressLogWeight={openWeighModal}
            />
          </Card>

          <Card>
            <GoalProgressCard
              startLb={state.profile.startWeightLb}
              currentLb={state.profile.currentWeightLb}
              goalLb={state.profile.goalWeightLb}
              rateLbPerWeek={state.strategy.rate}
              units={units}
            />
          </Card>
        </View>
      </ScrollView>

      <Modal
        visible={weighModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setWeighModalOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setWeighModalOpen(false)} />
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.lineStrong,
              },
            ]}
          >
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.ink }]}>Log weigh-in</Text>
              <Pressable
                onPress={() => setWeighModalOpen(false)}
                style={[styles.closeBtn, { backgroundColor: colors.sunken }]}
              >
                <Icon name="close" size={16} color={colors.ink} />
              </Pressable>
            </View>
            <Text style={[styles.modalSub, { color: colors.muted }]}>
              Updates your trend chart and Sunday target recalculation.
            </Text>
            <View style={styles.weightInputRow}>
              <TextInput
                value={weightInput}
                onChangeText={(t) => {
                  setWeightInput(t);
                  if (weightError) setWeightError(null);
                }}
                keyboardType="decimal-pad"
                autoFocus
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.raised,
                    borderColor: colors.lineStrong,
                    color: colors.ink,
                  },
                ]}
              />
              <Text style={[styles.unitBadge, { color: colors.muted }]}>{unitLabel}</Text>
            </View>
            {weightError ? (
              <Text style={[styles.modalSub, { color: colors.bad }]}>{weightError}</Text>
            ) : null}
            <Pressable
              onPress={handleSaveWeight}
              style={({ pressed }) => [
                styles.saveBtn,
                { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.saveBtnText, { color: colors.brandInk }]}>Save weigh-in</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    paddingBottom: 28,
  },
  body: {
    paddingHorizontal: 14,
    paddingTop: 8,
    gap: 18,
  },
  menusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menusBtnText: { flex: 1, gap: 2 },
  menusTitle: {
    fontFamily: FONTS.displayBold,
    fontSize: 15,
    letterSpacing: -0.2,
  },
  menusSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  secHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 8,
  },
  secTitle: {
    fontFamily: FONTS.displayBold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 20,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontFamily: FONTS.displayBold,
    fontSize: 20,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSub: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    marginTop: 6,
    marginBottom: 16,
  },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
  },
  input: {
    flex: 1,
    minHeight: 50,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontFamily: FONTS.semiBold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  unitBadge: {
    fontFamily: FONTS.semiBold,
    fontSize: 16,
  },
  saveBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
});
