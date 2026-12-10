import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { GoalMode } from '@/store/types';
import { computeStrategyPlan } from '@/store/seedData';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { AdaptCard } from '@/components/ui/AdaptCard';
import { Icon } from '@/components/ui/Icons';
import { StrategyVisuals } from '@/components/ui/StrategyVisuals';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { FilterChip } from '@/components/ui/FilterChips';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

export default function StrategyScreen() {
  const { colors } = useTheme();
  const { state, plan, updateStrategy } = useAppState();
  const { refreshControl } = usePullToRefresh();

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [draftGoal, setDraftGoal] = useState<GoalMode>(state.strategy.goal);
  const [draftRate, setDraftRate] = useState<number>(state.strategy.rate);
  const [draftExp, setDraftExp] = useState<number>(state.strategy.expenditure);

  const openAdjust = () => {
    setDraftGoal(state.strategy.goal);
    setDraftRate(state.strategy.rate);
    setDraftExp(state.strategy.expenditure);
    setAdjustOpen(true);
  };

  const draftPlan = computeStrategyPlan({
    goal: draftGoal,
    rate: draftGoal === 'maintain' ? 0 : draftRate,
    expenditure: draftExp,
  });

  const rateOptions =
    draftGoal === 'lose'
      ? [-0.5, -1.0, -1.5]
      : draftGoal === 'build'
        ? [0.25, 0.5, 0.75]
        : [];

  const handleSaveStrategy = () => {
    updateStrategy({
      goal: draftGoal,
      rate: draftGoal === 'maintain' ? 0 : draftRate,
      expenditure: draftExp,
    });
    setAdjustOpen(false);
  };

  const renderExplainer = () => {
    const expStr = state.strategy.expenditure.toLocaleString();
    const rateAbs = Math.abs(state.strategy.rate);
    const rateText = rateAbs % 1 === 0 ? rateAbs.toFixed(0) : rateAbs.toFixed(1);
    const deltaAbs = Math.abs(plan.delta).toLocaleString();

    if (state.strategy.goal === 'maintain') {
      return (
        <Text style={[styles.explainer, { color: colors.muted }]}>
          Based on your logged weight and intake, we estimate you burn about{' '}
          <Text style={[styles.boldInk, { color: colors.ink }]}>{expStr} kcal</Text> a day. To
          maintain your current weight, your daily target matches your expenditure.
        </Text>
      );
    }

    if (state.strategy.goal === 'build') {
      return (
        <Text style={[styles.explainer, { color: colors.muted }]}>
          Based on your logged weight and intake, we estimate you burn about{' '}
          <Text style={[styles.boldInk, { color: colors.ink }]}>{expStr} kcal</Text> a day. To gain{' '}
          <Text style={[styles.boldInk, { color: colors.ink }]}>{rateText} lb a week</Text>, we add
          a <Text style={[styles.boldInk, { color: colors.ink }]}>{deltaAbs} kcal</Text> surplus to
          support lean muscle growth.
        </Text>
      );
    }

    return (
      <Text style={[styles.explainer, { color: colors.muted }]}>
        Based on your logged weight and intake, we estimate you burn about{' '}
        <Text style={[styles.boldInk, { color: colors.ink }]}>{expStr} kcal</Text> a day. To lose{' '}
        <Text style={[styles.boldInk, { color: colors.ink }]}>{rateText} lb a week</Text>, we set
        your target <Text style={[styles.boldInk, { color: colors.ink }]}>{deltaAbs} kcal</Text>{' '}
        below that — a pace that keeps enough protein and energy for campus life.
      </Text>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <ScreenHeader eyebrow="Your plan" title="Strategy" />

        <View style={styles.body}>
          <View style={[styles.goalPill, { backgroundColor: colors.brandSoft }]}>
            <Text style={[styles.goalPillText, { color: colors.brandText }]}>{plan.goalChip}</Text>
          </View>

          <Card>
            <View style={styles.secHead}>
              <Text style={[styles.secTitle, { color: colors.ink }]}>How we set your target</Text>
            </View>

            <StrategyVisuals
              expenditure={state.strategy.expenditure}
              plan={plan}
              showSparkline
              showEquation={false}
              showWeeklyBars={false}
            />

            {renderExplainer()}

            <View style={{ marginTop: 14 }}>
              <StrategyVisuals
                expenditure={state.strategy.expenditure}
                plan={plan}
                showSparkline={false}
                showEquation
                showWeeklyBars={false}
              />
            </View>
          </Card>

          <Card>
            <View style={styles.secHead}>
              <Text style={[styles.secTitle, { color: colors.ink }]}>This Week&apos;s Targets</Text>
            </View>

            <StrategyVisuals
              expenditure={state.strategy.expenditure}
              plan={plan}
              showSparkline={false}
              showEquation={false}
              showWeeklyBars
            />
          </Card>

          <Card>
            <AdaptCard />
          </Card>

          <Text style={[styles.caption, { color: colors.muted }]}>
            Re-fitted from your logged weight and intake, at most once a week. Until there is
            enough logged to fit, this stays the formula estimate from onboarding.
          </Text>

          <Pressable
            onPress={openAdjust}
            style={({ pressed }) => [
              styles.lineBtn,
              {
                borderColor: colors.lineStrong,
                backgroundColor: pressed ? colors.raised : 'transparent',
              },
            ]}
          >
            <Text style={[styles.lineBtnText, { color: colors.ink }]}>Adjust Strategy</Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={adjustOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAdjustOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setAdjustOpen(false)} />
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.lineStrong,
              },
            ]}
          >
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>Adjust Strategy</Text>
              <Pressable
                onPress={() => setAdjustOpen(false)}
                style={[styles.closeBtn, { backgroundColor: colors.sunken }]}
              >
                <Icon name="close" size={16} color={colors.ink} />
              </Pressable>
            </View>

            <Text style={[styles.fieldLbl, { color: colors.muted }]}>Goal mode</Text>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'lose' as GoalMode, label: 'Lose fat' },
                { value: 'maintain' as GoalMode, label: 'Maintain' },
                { value: 'build' as GoalMode, label: 'Build' },
              ]}
              value={draftGoal}
              onChange={(g) => {
                setDraftGoal(g);
                if (g === 'lose') setDraftRate(-1.0);
                else if (g === 'build') setDraftRate(0.5);
                else setDraftRate(0);
              }}
            />

            {rateOptions.length > 0 ? (
              <>
                <Text style={[styles.fieldLbl, { color: colors.muted, marginTop: 16 }]}>
                  Weekly pace
                </Text>
                <View style={styles.chips}>
                  {rateOptions.map((r) => (
                    <FilterChip
                      key={r}
                      label={`${r > 0 ? '+' : '−'}${Math.abs(r)} lb/wk`}
                      selected={Math.abs(draftRate - r) < 0.01}
                      onPress={() => setDraftRate(r)}
                    />
                  ))}
                </View>
              </>
            ) : null}

            <Text style={[styles.fieldLbl, { color: colors.muted, marginTop: 16 }]}>
              Estimated expenditure
            </Text>
            <View style={styles.expRow}>
              <Pressable
                onPress={() => setDraftExp((e) => Math.max(1400, e - 50))}
                style={[styles.stepBtn, { borderColor: colors.lineStrong }]}
              >
                <Icon name="minus" size={16} color={colors.ink} />
              </Pressable>
              <Text style={[styles.expVal, { color: colors.ink }]}>
                {draftExp.toLocaleString()} kcal
              </Text>
              <Pressable
                onPress={() => setDraftExp((e) => Math.min(4500, e + 50))}
                style={[styles.stepBtn, { borderColor: colors.lineStrong }]}
              >
                <Icon name="plus" size={16} color={colors.ink} />
              </Pressable>
            </View>

            <View style={[styles.previewBox, { backgroundColor: colors.sunken }]}>
              <Text style={[styles.previewLbl, { color: colors.muted }]}>New daily target</Text>
              <Text style={[styles.previewVal, { color: colors.ink }]}>
                {draftPlan.target.toLocaleString()} kcal · {draftPlan.protein}P / {draftPlan.carbs}C /{' '}
                {draftPlan.fat}F
              </Text>
            </View>

            <Pressable
              onPress={handleSaveStrategy}
              style={({ pressed }) => [
                styles.solidBtn,
                { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
                Save Strategy
              </Text>
            </Pressable>
          </View>
        </View>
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
  goalPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  goalPillText: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  secHead: {
    marginBottom: 10,
  },
  secTitle: {
    fontFamily: FONTS.displayBold,
    fontSize: 18,
    letterSpacing: -0.3,
  },
  explainer: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
    lineHeight: 21,
    marginTop: 10,
  },
  boldInk: {
    fontFamily: FONTS.semiBold,
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 14,
    marginTop: 16,
    flexWrap: 'wrap',
  },
  eqTerm: {
    alignItems: 'center',
  },
  eqVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 22,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  eqSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  eqDash: {
    width: 10,
    height: 3,
    borderRadius: 2,
  },
  eqLbl: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  eqOp: {
    fontFamily: FONTS.regular,
    fontSize: 22,
    paddingTop: 2,
  },
  progGrid: {
    flexDirection: 'row',
    gap: 6,
    height: 220,
    marginTop: 6,
  },
  pcol: {
    flex: 1,
    gap: 3,
  },
  kt: {
    height: 24,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ktText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  blk: {
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blkText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  dl: {
    textAlign: 'center',
    fontFamily: FONTS.medium,
    fontSize: 11.5,
    marginTop: 4,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
    marginTop: 14,
    flexWrap: 'wrap',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendBox: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  caption: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    textAlign: 'center',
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontFamily: FONTS.bold,
    fontSize: 20,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLbl: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    marginBottom: 8,
  },
  seg: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.pill,
    gap: 2,
  },
  segBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: {
    fontSize: 13.5,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  expRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expVal: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  previewBox: {
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 18,
    marginBottom: 16,
  },
  previewLbl: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  previewVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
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
