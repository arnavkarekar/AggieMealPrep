import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { INITIAL_WEIGHT_SERIES, computeStrategyPlan } from '@/store/seedData';
import { GoalMode } from '@/store/types';
import { BrandLockup, Icon, IconName } from '@/components/ui/Icons';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { CalorieGauge } from '@/components/ui/CalorieGauge';
import { MacroBars } from '@/components/ui/MacroBars';
import { GoalProgressCard } from '@/components/ui/GoalProgressCard';
import { WeightChart } from '@/components/ui/WeightChart';
import { PricePill } from '@/components/ui/PricePill';
import { PriceInput } from '@/components/ui/PriceInput';
import { MealSpendStrip } from '@/components/ui/MealSpendStrip';
import { FilterChips } from '@/components/ui/FilterChips';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { RadioOptionCard } from '@/components/ui/RadioOptionCard';
import { StrategyVisuals } from '@/components/ui/StrategyVisuals';
import { AnimatedPlusButton } from '@/components/ui/AnimatedPlusButton';
import { AnimatedTabBarShell } from '@/components/ui/CustomTabBar';
import { hapticMedium, hapticSelect, hapticTap } from '@/utils/haptics';

const ALL_ICONS: IconName[] = [
  'dashboard',
  'foodLog',
  'plus',
  'minus',
  'strategy',
  'more',
  'search',
  'close',
  'chevronRight',
  'chevronLeft',
  'arrowDown',
  'arrowUp',
  'theme',
  'sun',
  'bell',
  'mail',
  'lock',
  'target',
  'list',
  'units',
  'exportData',
  'trash',
  'check',
  'dollar',
  'edit',
];

function AnimatedHorizontalBar({ pct, color }: { pct: number; color: string }) {
  const { colors } = useTheme();
  const anim = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: pct,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [pct, anim]);

  const width = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.mrowTrack, { backgroundColor: colors.track }]}>
      <Animated.View style={[styles.mrowFill, { width, backgroundColor: color }]} />
    </View>
  );
}

function Section({
  num,
  title,
  subtitle,
  children,
}: {
  num: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.secHeader}>
        <View style={[styles.numBadge, { backgroundColor: colors.brand }]}>
          <Text style={[styles.numText, { color: colors.brandInk }]}>#{num}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.secTitle, { color: colors.ink }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.secSub, { color: colors.muted }]}>{subtitle}</Text>
          ) : null}
        </View>
      </View>
      {children}
    </View>
  );
}

export default function DevShowcaseScreen() {
  const { colors, mode, toggleTheme } = useTheme();
  const router = useRouter();

  const [textVal, setTextVal] = useState('chicken');
  const [errVal, setErrVal] = useState('not-an-email');
  const [searchVal, setSearchVal] = useState('');
  const [activeChip, setActiveChip] = useState('All');
  const [segGoal, setSegGoal] = useState<GoalMode>('lose');
  const [segUnit, setSegUnit] = useState<number>(0);
  const [switchOn, setSwitchOn] = useState(true);
  const [qty, setQty] = useState(1.5);
  const [radioGoal, setRadioGoal] = useState<GoalMode>('lose');
  const [gaugeEaten, setGaugeEaten] = useState(1295);
  const [selectedFoodIdx, setSelectedFoodIdx] = useState(0);
  const [activeTabPreview, setActiveTabPreview] = useState('index');
  const [demoPrice, setDemoPrice] = useState('6.49');

  const demoPlan = computeStrategyPlan({
    goal: segGoal,
    rate: segGoal === 'lose' ? -1.0 : segGoal === 'build' ? 0.5 : 0,
    expenditure: 2350,
  });

  const swatches = [
    { name: 'Brand', hex: colors.brand },
    { name: 'Brand Text', hex: colors.brandText },
    { name: 'BG', hex: colors.bg },
    { name: 'Surface', hex: colors.surface },
    { name: 'Sunken', hex: colors.sunken },
    { name: 'Ink', hex: colors.ink },
    { name: 'Muted', hex: colors.muted },
    { name: 'Cal (k)', hex: colors.k },
    { name: 'Prot (p)', hex: colors.p },
    { name: 'Carb (c)', hex: colors.c },
    { name: 'Fat (f)', hex: colors.f },
    { name: 'Exp', hex: colors.exp },
    { name: 'Good', hex: colors.good },
    { name: 'Warn', hex: colors.warn },
    { name: 'Bad', hex: colors.bad },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        eyebrow="Component Catalog · 21 Items"
        title="Dev UI Kit"
        right={
          <View style={styles.headActions}>
            <Pressable
              onPress={toggleTheme}
              accessibilityLabel="Switch theme"
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.iconBtn,
                {
                  backgroundColor: pressed || hovered ? colors.raised : colors.surface,
                  borderColor: hovered ? colors.ink : colors.lineStrong,
                },
              ]}
            >
              <Icon name="theme" size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              accessibilityLabel="Back to app"
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.iconBtn,
                {
                  backgroundColor: pressed || hovered ? colors.raised : colors.surface,
                  borderColor: hovered ? colors.ink : colors.lineStrong,
                },
              ]}
            >
              <Icon name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.banner, { backgroundColor: colors.brandSoft }]}>
          <Text style={[styles.bannerText, { color: colors.brandText }]}>
            Viewing {mode === 'dark' ? 'Dark' : 'Light'} theme · Reference any component by its
            #number to critique or refine it.
          </Text>
        </View>

        {/* #01 Color Tokens */}
        <Section num="01" title="Color & Macro Tokens" subtitle="Theme palette & validated macro colors">
          <Card>
            <View style={styles.swatchGrid}>
              {swatches.map((s) => (
                <View key={s.name} style={styles.swatchItem}>
                  <View
                    style={[
                      styles.swatchDot,
                      { backgroundColor: s.hex, borderColor: colors.lineStrong },
                    ]}
                  />
                  <Text style={[styles.swatchName, { color: colors.ink }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={[styles.swatchHex, { color: colors.muted }]} numberOfLines={1}>
                    {s.hex}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        </Section>

        {/* #02 Brand & Screen Header */}
        <Section num="02" title="Brand Lockup & Screen Header" subtitle="TAMU mark + top maroon accent bar">
          <Card style={{ gap: 16 }}>
            <BrandLockup />
            <View style={[styles.divider, { backgroundColor: colors.line }]} />
            <View>
              <View style={[styles.accentBar, { backgroundColor: colors.brand }]} />
              <Text style={[styles.eyebrow, { color: colors.brandText }]}>Tuesday, Nov 25</Text>
              <Text style={[styles.h1Demo, { color: colors.ink }]}>Dashboard</Text>
            </View>
          </Card>
        </Section>

        {/* #03 Iconography */}
        <Section num="03" title="Iconography" subtitle="23 custom 20px SVG icons">
          <Card>
            <View style={styles.iconGrid}>
              {ALL_ICONS.map((name) => (
                <View key={name} style={[styles.iconTile, { backgroundColor: colors.raised }]}>
                  <Icon name={name} size={20} color={colors.ink} />
                  <Text style={[styles.iconLbl, { color: colors.muted }]} numberOfLines={1}>
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        </Section>

        {/* #04 Buttons */}
        <Section num="04" title="Buttons" subtitle="Solid, Outlined, Danger, Pill, Icon & Disabled">
          <Card style={{ gap: 10 }}>
            <Pressable
              onPress={hapticMedium}
              style={({ pressed }) => [
                styles.btnSolid,
                {
                  backgroundColor: colors.brand,
                  opacity: pressed ? 0.85 : 1,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.brandInk }]}>Primary Solid Button</Text>
            </Pressable>

            <Pressable
              onPress={hapticTap}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.btnLine,
                {
                  borderColor: hovered ? colors.ink : colors.lineStrong,
                  backgroundColor: pressed || hovered ? colors.raised : 'transparent',
                },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.ink }]}>Secondary Outlined Button</Text>
            </Pressable>

            <Pressable
              onPress={hapticMedium}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.btnLine,
                {
                  borderColor: pressed || hovered ? colors.bad : colors.lineStrong,
                  backgroundColor: pressed || hovered ? colors.badSoft : 'transparent',
                },
              ]}
            >
              <Text style={[styles.btnText, { color: colors.bad }]}>Danger Action Button</Text>
            </Pressable>

            <View style={styles.rowWrap}>
              <Pressable
                onPress={hapticTap}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.pillBtn,
                  {
                    backgroundColor: pressed || hovered ? colors.raised : colors.surface,
                    borderColor: hovered ? colors.ink : colors.lineStrong,
                  },
                ]}
              >
                <Icon name="plus" size={15} color={colors.ink} />
                <Text style={[styles.pillBtnText, { color: colors.ink }]}>Add food to today</Text>
              </Pressable>

              <Pressable
                onPress={hapticTap}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.iconBtn,
                  {
                    backgroundColor: pressed || hovered ? colors.raised : colors.surface,
                    borderColor: hovered ? colors.ink : colors.lineStrong,
                  },
                ]}
              >
                <Icon name="chevronRight" size={18} color={colors.ink} />
              </Pressable>

              <Pressable
                disabled
                style={[
                  styles.btnSolid,
                  { backgroundColor: colors.brand, opacity: 0.42, paddingHorizontal: 18 },
                ]}
              >
                <Text style={[styles.btnText, { color: colors.brandInk }]}>Disabled</Text>
              </Pressable>
            </View>
          </Card>
        </Section>

        {/* #05 Textboxes & Search Fields */}
        <Section num="05" title="Textboxes & Search Fields" subtitle="Standard input, error state & underlined search">
          <Card style={{ gap: 14 }}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>Standard labeled input</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  value={textVal}
                  onChangeText={setTextVal}
                  placeholder="Dining hall dish or food"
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
                {textVal.length > 0 ? (
                  <Pressable
                    onPress={() => setTextVal('')}
                    style={[styles.clearBtn, { backgroundColor: colors.sunken }]}
                  >
                    <Icon name="close" size={14} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.muted }]}>Error state input</Text>
              <TextInput
                value={errVal}
                onChangeText={setErrVal}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.bad,
                    color: colors.ink,
                  },
                ]}
              />
              <Text style={[styles.errText, { color: colors.bad }]}>
                Enter a valid TAMU email address.
              </Text>
            </View>

            <View style={[styles.searchPlain, { borderBottomColor: colors.lineStrong }]}>
              <Icon name="search" size={18} color={colors.muted} />
              <TextInput
                value={searchVal}
                onChangeText={setSearchVal}
                placeholder="Plain underlined search (Food Log)…"
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
            </View>
          </Card>
        </Section>

        {/* #06 Filter Chips */}
        <Section num="06" title="Filter Chips" subtitle="Spring scale press + smooth color transition">
          <Card>
            <FilterChips
              options={['All', 'Dining halls', 'Restaurants', 'My Foods', 'Quick add']}
              value={activeChip}
              onChange={setActiveChip}
            />
          </Card>
        </Section>

        {/* #07 Segmented Controls */}
        <Section num="07" title="Segmented Controls" subtitle="Smooth sliding pill indicator">
          <Card style={{ gap: 14 }}>
            <SegmentedControl
              fullWidth
              options={[
                { value: 'lose' as GoalMode, label: 'Lose fat' },
                { value: 'maintain' as GoalMode, label: 'Maintain' },
                { value: 'build' as GoalMode, label: 'Build' },
              ]}
              value={segGoal}
              onChange={setSegGoal}
            />

            <SegmentedControl
              options={[
                { value: 0, label: '6 oz' },
                { value: 1, label: '100 g' },
              ]}
              value={segUnit}
              onChange={setSegUnit}
            />
          </Card>
        </Section>

        {/* #08 Toggle Switch & Status Pill */}
        <Section num="08" title="Switch & Goal Pill" subtitle="Preference toggle & soft-tinted status pill">
          <Card style={{ gap: 14 }}>
            <View style={styles.switchRow}>
              <Text style={[styles.rowTitle, { color: colors.ink }]}>Meal reminders</Text>
              <Switch
                value={switchOn}
                onValueChange={setSwitchOn}
                trackColor={{ false: colors.track, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={[styles.goalPill, { backgroundColor: colors.brandSoft }]}>
              <Text style={[styles.goalPillText, { color: colors.brandText }]}>
                Goal: Lose 1 lb / week
              </Text>
            </View>
          </Card>
        </Section>

        {/* #09 Quantity Stepper */}
        <Section num="09" title="Quantity Stepper" subtitle="Capsule stepper with animated pop & quick presets">
          <Card>
            <QuantityStepper value={qty} onChange={setQty} showPresets />
          </Card>
        </Section>

        {/* #10 Radio Option Cards */}
        <Section num="10" title="Radio Option Cards" subtitle="Gradual color, border & radio dot transitions">
          <View style={{ gap: 10 }}>
            {(
              [
                { id: 'lose', title: 'Lose fat', sub: 'Eat below expenditure', icon: 'arrowDown' },
                { id: 'maintain', title: 'Maintain weight', sub: 'Eat at expenditure', icon: 'minus' },
                { id: 'build', title: 'Build muscle', sub: 'Eat above expenditure', icon: 'arrowUp' },
              ] as { id: GoalMode; title: string; sub: string; icon: IconName }[]
            ).map((opt) => (
              <RadioOptionCard
                key={opt.id}
                title={opt.title}
                subtitle={opt.sub}
                icon={opt.icon}
                selected={radioGoal === opt.id}
                onPress={() => setRadioGoal(opt.id)}
              />
            ))}
          </View>
        </Section>

        {/* #11 Calorie Gauge Arc */}
        <Section
          num="11"
          title="Calorie Gauge Arc"
          subtitle="Animated counting numbers, smooth arc fill & gradual color shift"
        >
          <Card>
            <CalorieGauge eaten={gaugeEaten} target={1850} />
            <View style={[styles.chips, { justifyContent: 'center', marginTop: 12 }]}>
              <FilterChips
                options={['Empty (0)', 'Half (925)', 'Normal (1,295)', 'Near (1,750)', 'Over (2,080)']}
                value={
                  gaugeEaten === 0
                    ? 'Empty (0)'
                    : gaugeEaten === 925
                      ? 'Half (925)'
                      : gaugeEaten === 1295
                        ? 'Normal (1,295)'
                        : gaugeEaten === 1750
                          ? 'Near (1,750)'
                          : 'Over (2,080)'
                }
                onChange={(lbl) => {
                  if (lbl.startsWith('Empty')) setGaugeEaten(0);
                  else if (lbl.startsWith('Half')) setGaugeEaten(925);
                  else if (lbl.startsWith('Normal')) setGaugeEaten(1295);
                  else if (lbl.startsWith('Near')) setGaugeEaten(1750);
                  else setGaugeEaten(2080);
                }}
              />
            </View>
          </Card>
        </Section>

        {/* #12 Macro Progress Bars */}
        <Section num="12" title="Macro Progress Bars" subtitle="Smoothly animated 3-column progress fills">
          <Card>
            <MacroBars p={142} pGoal={165} c={97} cGoal={158} f={51} fGoal={62} />
          </Card>
        </Section>

        {/* #13 Horizontal Macro Rows & After-Adding Banner */}
        <Section
          num="13"
          title="Horizontal Macro Rows & Budget Banner"
          subtitle="Animated serving breakdown from Add Food bottom sheet"
        >
          <Card>
            {[
              { label: 'Protein', val: 48, pct: 29, color: colors.p },
              { label: 'Fat', val: 6, pct: 10, color: colors.f },
              { label: 'Carbs', val: 40, pct: 25, color: colors.c },
            ].map((m, i) => (
              <View
                key={m.label}
                style={[styles.mrow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}
              >
                <View style={styles.mrowLab}>
                  <View style={[styles.dot, { backgroundColor: m.color }]} />
                  <Text style={[styles.mrowText, { color: colors.ink }]}>{m.label}</Text>
                </View>
                <AnimatedHorizontalBar pct={m.pct} color={m.color} />
                <Text style={[styles.mrowVal, { color: colors.ink }]}>{m.val} g</Text>
              </View>
            ))}

            <View style={[styles.afterBox, { backgroundColor: colors.sunken, marginTop: 12 }]}>
              <Text style={[styles.afterLbl, { color: colors.muted }]}>After adding (normal)</Text>
              <Text style={[styles.afterVal, { color: colors.ink }]}>295 kcal left</Text>
            </View>
            <View style={[styles.afterBox, { backgroundColor: colors.badSoft, marginTop: 8 }]}>
              <Text style={[styles.afterLbl, { color: colors.muted }]}>After adding (over)</Text>
              <Text style={[styles.afterVal, { color: colors.bad }]}>180 kcal over</Text>
            </View>
          </Card>
        </Section>

        {/* #14 Goal Progress Bar */}
        <Section num="14" title="Goal Progress Bar" subtitle="Animated fill + sliding milestone tick">
          <Card>
            <GoalProgressCard
              startLb={178}
              currentLb={164.2}
              goalLb={150}
              rateLbPerWeek={-1.0}
              units="imperial"
            />
          </Card>
        </Section>

        {/* #15 Weight Trend Sparkline */}
        <Section
          num="15"
          title="Weight Trend Sparkline"
          subtitle="Rises smoothly from baseline on load & range switch"
        >
          <Card>
            <WeightChart seriesByRange={INITIAL_WEIGHT_SERIES} units="imperial" />
          </Card>
        </Section>

        {/* #16 Strategy Equation & Weekly Stacked Columns */}
        <Section
          num="16"
          title="Strategy Equation & Weekly Columns"
          subtitle="Gradient sparkline, counting equation cards & interactive staggered day bars"
        >
          <Card>
            <StrategyVisuals expenditure={2350} plan={demoPlan} />
          </Card>
        </Section>

        {/* #17 Timeline Rail Cards */}
        <Section
          num="17"
          title="Timeline Rail Cards"
          subtitle="Interactive hover & press tint on meal cards"
        >
          <View style={styles.railDay}>
            <View style={styles.dateCol}>
              <Text style={[styles.dayNum, { color: colors.brandText }]}>25</Text>
              <Text style={[styles.dow, { color: colors.muted }]}>Tue</Text>
              <View style={[styles.railLine, { backgroundColor: colors.lineStrong }]} />
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {[
                { name: 'Egg White & Spinach Scramble', meta: '7:42 AM · Duncan', kc: 230, c: colors.k },
                { name: 'Grilled Chicken Burrito Bowl', meta: '12:18 PM · Chipotle', kc: 520, c: colors.p },
                { name: 'Protein Shake', meta: '6:32 PM · My Foods', kc: 130, c: colors.f },
              ].map((it) => (
                <Pressable
                  key={it.name}
                  onPress={hapticTap}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.railCard,
                    {
                      backgroundColor: pressed
                        ? colors.brandSoft
                        : hovered
                          ? colors.raised
                          : colors.surface,
                      borderLeftColor: it.c,
                      borderTopColor:
                        pressed || hovered
                          ? colors.lineStrong
                          : mode === 'light'
                            ? colors.line
                            : 'transparent',
                      borderRightColor:
                        pressed || hovered
                          ? colors.lineStrong
                          : mode === 'light'
                            ? colors.line
                            : 'transparent',
                      borderBottomColor:
                        pressed || hovered
                          ? colors.lineStrong
                          : mode === 'light'
                            ? colors.line
                            : 'transparent',
                      transform: [{ scale: pressed ? 0.985 : 1 }],
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.railName, { color: colors.ink }]} numberOfLines={1}>
                      {it.name}
                    </Text>
                    <Text style={[styles.railMeta, { color: colors.muted }]}>{it.meta}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.railKc, { color: colors.ink }]}>{it.kc}</Text>
                    <Text style={[styles.railKcUnit, { color: colors.muted }]}>kcal</Text>
                  </View>
                </Pressable>
              ))}
              <View style={[styles.emptyBox, { borderColor: colors.lineStrong }]}>
                <Text style={[styles.emptyText, { color: colors.muted }]}>
                  Empty state box (dashed border)
                </Text>
              </View>
            </View>
          </View>
        </Section>

        {/* #18 Food Search Result Rows */}
        <Section
          num="18"
          title="Food Search Result Rows"
          subtitle="Tap row to select · tap + button for spin-to-check animation"
        >
          <View
            style={[
              styles.rowsCard,
              {
                backgroundColor: colors.surface,
                borderColor: mode === 'light' ? colors.line : 'transparent',
                borderWidth: mode === 'light' ? 1 : 0,
              },
            ]}
          >
            {[
              { name: 'Grilled chicken breast', sub: '6 oz', p: 48, f: 6, c: 0, kc: 260 },
              {
                name: 'Grilled chicken sandwich',
                sub: '1 sandwich · Chick-fil-A',
                p: 43,
                f: 15,
                c: 40,
                kc: 420,
              },
            ].map((item, idx) => {
              const sel = selectedFoodIdx === idx;
              return (
                <Pressable
                  key={item.name}
                  onPress={() => {
                    hapticSelect();
                    setSelectedFoodIdx(idx);
                  }}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    styles.resRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                    {
                      backgroundColor: sel
                        ? colors.brandSoft
                        : pressed || hovered
                          ? colors.raised
                          : 'transparent',
                    },
                    sel && {
                      borderLeftWidth: 3,
                      borderLeftColor: colors.brandText,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.resName, { color: colors.ink }]}>{item.name}</Text>
                    <Text style={[styles.resSub, { color: colors.muted }]}>{item.sub}</Text>
                    <View style={styles.mdots}>
                      <View style={styles.mdotItem}>
                        <View style={[styles.mdot, { backgroundColor: colors.p }]} />
                        <Text style={[styles.mdotText, { color: colors.muted }]}>{item.p}P</Text>
                      </View>
                      <View style={styles.mdotItem}>
                        <View style={[styles.mdot, { backgroundColor: colors.f }]} />
                        <Text style={[styles.mdotText, { color: colors.muted }]}>{item.f}F</Text>
                      </View>
                      <View style={styles.mdotItem}>
                        <View style={[styles.mdot, { backgroundColor: colors.c }]} />
                        <Text style={[styles.mdotText, { color: colors.muted }]}>{item.c}C</Text>
                      </View>
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.resKcVal, { color: colors.ink }]}>{item.kc}</Text>
                    <Text style={[styles.resKcUnit, { color: colors.muted }]}>kcal</Text>
                  </View>
                  <AnimatedPlusButton />
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* #19 Settings List & Profile Card */}
        <Section
          num="19"
          title="Profile Card & Settings Rows"
          subtitle="Interactive hover & press feedback on card & rows"
        >
          <View style={{ gap: 12 }}>
            <Pressable onPress={hapticTap}>
              {({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => (
                <Card
                  style={[
                    styles.profileCard,
                    {
                      backgroundColor: pressed
                        ? colors.brandSoft
                        : hovered
                          ? colors.raised
                          : colors.surface,
                      transform: [{ scale: pressed ? 0.99 : 1 }],
                    },
                  ]}
                >
                  <View style={[styles.avatar, { backgroundColor: colors.sunken }]}>
                    <Text style={[styles.avatarText, { color: colors.ink }]}>JR</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.railMeta, { color: colors.muted }]}>Welcome</Text>
                    <Text style={[styles.resName, { color: colors.ink }]}>Jordan Ramirez</Text>
                  </View>
                  <View
                    style={[
                      styles.iconBtn,
                      {
                        backgroundColor: hovered ? colors.brand : colors.surface,
                        borderColor: hovered ? colors.brand : colors.lineStrong,
                        transform: [{ translateX: hovered ? 2 : 0 }],
                      },
                    ]}
                  >
                    <Icon
                      name="chevronRight"
                      size={18}
                      color={hovered ? colors.brandInk : colors.ink}
                    />
                  </View>
                </Card>
              )}
            </Pressable>

            <View
              style={[
                styles.rowsCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {(
                [
                  { icon: 'strategy', title: 'Goal & strategy', sub: 'Lose 1 lb / week' },
                  { icon: 'target', title: 'Body stats', sub: "5'8\" · 164.2 lb" },
                ] as { icon: IconName; title: string; sub: string }[]
              ).map((r, i) => (
                <Pressable key={r.title} onPress={hapticTap}>
                  {({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => (
                    <View
                      style={[
                        styles.srow,
                        i > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                        {
                          backgroundColor: pressed
                            ? colors.brandSoft
                            : hovered
                              ? colors.raised
                              : 'transparent',
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.ibadge,
                          {
                            backgroundColor: pressed || hovered ? colors.brand : colors.brandSoft,
                          },
                        ]}
                      >
                        <Icon
                          name={r.icon}
                          size={17}
                          color={pressed || hovered ? colors.brandInk : colors.brandText}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: colors.ink }]}>{r.title}</Text>
                        <Text style={[styles.rowSub, { color: colors.muted }]}>{r.sub}</Text>
                      </View>
                      <View style={{ transform: [{ translateX: hovered ? 3 : 0 }] }}>
                        <Icon
                          name="chevronRight"
                          size={18}
                          color={hovered ? colors.brandText : colors.muted}
                        />
                      </View>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        </Section>

        {/* #20 Bottom Tab Bar & Center FAB */}
        <Section
          num="20"
          title="Bottom Tab Bar & Center FAB"
          subtitle="Sliding active highlight pill + unmistakable selected icon & top bar"
        >
          <AnimatedTabBarShell
            standalone
            activeTabName={activeTabPreview}
            onSelectTab={setActiveTabPreview}
            onPressFab={() => {}}
          />
        </Section>

        {/* #21 Meal Pricing Components */}
        <Section
          num="21"
          title="Meal Pricing Components"
          subtitle="PricePill, PriceInput with quick presets & MealSpendStrip"
        >
          <Card style={{ gap: 16 }}>
            <View style={styles.rowWrap}>
              <PricePill amount={3.75} size="sm" tone="subtle" />
              <PricePill amount={6.49} size="md" tone="neutral" />
              <PricePill amount={10.95} size="md" tone="brand" editable />
              <PricePill amount={22.95} size="lg" tone="brand" suffix="today" />
            </View>
            <PriceInput
              label="Meal price input"
              value={demoPrice}
              onChangeText={setDemoPrice}
            />
            <MealSpendStrip spend={22.95} mealCount={5} />
          </Card>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headActions: {
    flexDirection: 'row',
    gap: 8,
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
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 48,
    gap: 24,
  },
  banner: {
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bannerText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  section: {
    gap: 10,
  },
  secHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  numBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  numText: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  secTitle: {
    fontFamily: FONTS.displayBold,
    fontSize: 17,
    letterSpacing: -0.25,
  },
  secSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatchItem: {
    width: '30%',
    alignItems: 'flex-start',
    gap: 3,
  },
  swatchDot: {
    width: '100%',
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
  },
  swatchName: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
  },
  swatchHex: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  divider: {
    height: 1,
  },
  accentBar: {
    width: 28,
    height: 3,
    borderRadius: 2,
    marginBottom: 8,
  },
  eyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  h1Demo: {
    fontFamily: FONTS.bold,
    fontSize: 30,
    letterSpacing: -0.75,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconTile: {
    width: '22.5%',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 4,
  },
  iconLbl: {
    fontFamily: FONTS.regular,
    fontSize: 10,
  },
  btnSolid: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLine: {
    minHeight: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  pillBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  field: {
    gap: 6,
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  inputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  clearBtn: {
    position: 'absolute',
    right: 10,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
  },
  searchPlain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14.5,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  mrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  mrowLab: {
    width: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mrowText: {
    fontFamily: FONTS.regular,
    fontSize: 13.5,
  },
  mrowTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  mrowFill: {
    height: '100%',
    borderRadius: 3,
  },
  mrowVal: {
    width: 48,
    textAlign: 'right',
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  afterBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  afterLbl: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  afterVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  railDay: {
    flexDirection: 'row',
    gap: 14,
  },
  dateCol: {
    width: 42,
    alignItems: 'center',
  },
  dayNum: {
    fontFamily: FONTS.bold,
    fontSize: 19,
  },
  dow: {
    fontFamily: FONTS.medium,
    fontSize: 10.5,
  },
  railLine: {
    width: 2,
    flex: 1,
    marginTop: 6,
  },
  railCard: {
    borderRadius: RADII.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderLeftWidth: 3,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  railName: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  railMeta: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  railKc: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  railKcUnit: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 12,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
  },
  rowsCard: {
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  resRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  resName: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  resSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
  },
  mdots: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 3,
  },
  mdotItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mdot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  mdotText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
  },
  resKcVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  resKcUnit: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  srow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ibadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
  },
  rowSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
  },
});
