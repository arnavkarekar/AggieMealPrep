import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import { useAppState } from '@/store/AppContext';
import { formatPrice } from '@/store/seedData';
import { FoodItem } from '@/store/types';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Icon } from '@/components/ui/Icons';
import { PricePill } from '@/components/ui/PricePill';
import { PriceInput } from '@/components/ui/PriceInput';
import { FilterChip } from '@/components/ui/FilterChips';
import { useFoodSearch, type FoodFilter } from '@/hooks/useFoodSearch';
import { allergenConflict, allergenSummary, macroCaveat } from '@/store/dining';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { AnimatedPlusButton } from '@/components/ui/AnimatedPlusButton';



const FILTER_CHIPS: FoodFilter[] = [
  'All',
  'Dining halls',
  'Restaurants',
  'My Foods',
  'Quick add',
];

export default function AddFoodScreen() {
  const { colors, mode } = useTheme();
  const { state, allFoods, todayTotals, plan, addFoodToToday, addCustomFood } = useAppState();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FoodFilter>('All');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(allFoods[0] || null);
  const [qty, setQty] = useState(1);
  const [unitIdx, setUnitIdx] = useState<0 | 1>(0);
  const [editingSheetPrice, setEditingSheetPrice] = useState(false);
  const [customSheetPrice, setCustomSheetPrice] = useState<string | null>(null);

  // Quick add state
  const [quickName, setQuickName] = useState('');
  const [quickKcal, setQuickKcal] = useState('');
  const [quickP, setQuickP] = useState('');
  const [quickC, setQuickC] = useState('');
  const [quickF, setQuickF] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [saveToMyFoods, setSaveToMyFoods] = useState(true);

  /**
   * The campus catalogue is a thousand curated dishes on the server, not the
   * handful that used to ship in the bundle, so searching it is a debounced
   * request rather than a filter over an array. Saved foods stay local.
   *
   * Allergies are passed to the server, which drops a dish that declares the
   * allergen, might contain it, *or* published nothing at all — absence of
   * evidence is not safety.
   */
  const {
    sections: groupedSections,
    details: foodDetails,
    loading: searchLoading,
    loadingMore,
    hasMore,
    loadMore,
    offlineReason,
    total: searchTotal,
  } = useFoodSearch({
    query,
    filter: activeFilter,
    customFoods: state.customFoods,
    fallbackCatalogue: allFoods,
    excludeAllergen: state.profile.allergies[0],
  });

  /** The curated extras for whatever is open in the sheet, when it has any. */
  const selectedDetail = selectedFood ? foodDetails.get(selectedFood.id) : undefined;

  const selectFood = (item: FoodItem) => {
    setSelectedFood(item);
    setQty(1);
    setUnitIdx(0);
    setEditingSheetPrice(false);
    setCustomSheetPrice(null);
  };

  const formatTimeNow = () => {
    const now = new Date();
    return now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  };

  const handleLogSelected = () => {
    if (!selectedFood || !sheetStats) return;
    const hallLabel = selectedFood.location.split('·')[0].trim();

    addFoodToToday({
      name: selectedFood.name,
      meta: `${formatTimeNow()} · ${hallLabel}`,
      kcal: sheetStats.kcal,
      p: sheetStats.p,
      f: sheetStats.f,
      c: sheetStats.c,
      price: sheetStats.price,
      accent: selectedFood.dominant,
    });
    router.back();
  };

  const handleQuickAdd = () => {
    const kcal = parseInt(quickKcal, 10) || 0;
    if (kcal <= 0) return;
    const p = parseInt(quickP, 10) || 0;
    const c = parseInt(quickC, 10) || 0;
    const f = parseInt(quickF, 10) || 0;
    const parsedPrice = parseFloat(quickPrice);
    const price =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice * 100) / 100
        : 0;
    const name = quickName.trim() || 'Quick add meal';

    if (saveToMyFoods) {
      addCustomFood({
        name,
        source: 'My Foods',
        location: 'My Foods · Custom',
        section: 'My Foods',
        sectionMeta: 'Saved recipe',
        baseUnit: '1 serving',
        altUnit: '0.5 serving',
        altFactor: 0.5,
        kcal,
        p,
        f,
        c,
        price,
        dominant: p >= 25 ? 'p' : 'k',
      });
    }

    addFoodToToday({
      name,
      meta: `${formatTimeNow()} · My Foods`,
      kcal,
      p,
      f,
      c,
      price,
      accent: p >= 25 ? 'p' : 'k',
    });
    router.back();
  };

  // Destructured before the memo rather than reached into inside it: React
  // Compiler cannot correlate a `todayTotals.kcal` dependency with the value
  // the body reads, and refuses to compile the component when it cannot.
  const { kcal: eatenKcal, spend: spentToday } = todayTotals;

  // Sheet computed nutrition.
  //
  // Not memoized: it is a dozen multiplications on scalars, and React Compiler
  // drops a useMemo it judges unnecessary — which then trips its own
  // "manual memoization not preserved" check and stops it optimizing the whole
  // screen. An IIFE keeps the early return without the hook.
  const sheetStats = (() => {
    if (!selectedFood) return null;
    const factor = (unitIdx === 1 ? selectedFood.altFactor : 1) * qty;
    const kcal = Math.round(selectedFood.kcal * factor);
    const p = Math.round(selectedFood.p * factor);
    const f = Math.round(selectedFood.f * factor);
    const c = Math.round(selectedFood.c * factor);
    const baseScaledPrice = Math.round((selectedFood.price ?? 0) * factor * 100) / 100;
    const parsedOverride = customSheetPrice !== null ? parseFloat(customSheetPrice) : NaN;
    const price =
      customSheetPrice !== null
        ? Number.isFinite(parsedOverride) && parsedOverride >= 0
          ? Math.round(parsedOverride * 100) / 100
          : 0
        : baseScaledPrice;
    const pPct = Math.min(100, Math.round((p / Math.max(1, plan.protein)) * 100));
    const fPct = Math.min(100, Math.round((f / Math.max(1, plan.fat)) * 100));
    const cPct = Math.min(100, Math.round((c / Math.max(1, plan.carbs)) * 100));
    const afterLeft = plan.target - (eatenKcal + kcal);
    const afterSpend = Math.round((spentToday + price) * 100) / 100;
    return {
      kcal,
      p,
      f,
      c,
      price,
      baseScaledPrice,
      isPriceOverridden: customSheetPrice !== null,
      pPct,
      fPct,
      cPct,
      afterLeft,
      afterSpend,
      over: afterLeft < 0,
    };
  })();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScreenHeader
          eyebrow="Adding to today"
          title="Add food"
          right={
            <Pressable
              onPress={() => router.back()}
              accessibilityLabel="Close"
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.lineStrong,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Icon name="close" size={18} color={colors.ink} />
            </Pressable>
          }
        />

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.muted }]}>Search for a food</Text>
            <View style={styles.inputWrap}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Dining hall dish, restaurant item or your food"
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
              {query.length > 0 ? (
                <Pressable
                  onPress={() => setQuery('')}
                  style={[styles.clearBtn, { backgroundColor: colors.sunken }]}
                >
                  <Icon name="close" size={14} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {FILTER_CHIPS.map((chip) => (
              <FilterChip
                key={chip}
                label={chip}
                selected={activeFilter === chip}
                onPress={() => setActiveFilter(chip)}
              />
            ))}
          </ScrollView>

          {activeFilter === 'Quick add' ? (
            <View
              style={[
                styles.quickCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              <Text style={[styles.quickTitle, { color: colors.ink }]}>Quick add entry</Text>
              <Text style={[styles.quickSub, { color: colors.muted }]}>
                Log custom calories and macros directly to today&apos;s food log.
              </Text>

              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.muted }]}>Food name</Text>
                <TextInput
                  value={quickName}
                  onChangeText={setQuickName}
                  placeholder="e.g., Post-workout smoothie"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.raised,
                      borderColor: colors.lineStrong,
                      color: colors.ink,
                    },
                  ]}
                />
              </View>

              <View style={styles.quickGrid}>
                <View style={[styles.field, styles.flex]}>
                  <Text style={[styles.label, { color: colors.muted }]}>Calories *</Text>
                  <TextInput
                    value={quickKcal}
                    onChangeText={setQuickKcal}
                    keyboardType="number-pad"
                    placeholder="350"
                    placeholderTextColor={colors.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.raised,
                        borderColor: colors.lineStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>
                <View style={[styles.field, styles.flex]}>
                  <Text style={[styles.label, { color: colors.p }]}>Protein (g)</Text>
                  <TextInput
                    value={quickP}
                    onChangeText={setQuickP}
                    keyboardType="number-pad"
                    placeholder="30"
                    placeholderTextColor={colors.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.raised,
                        borderColor: colors.lineStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.quickGrid}>
                <View style={[styles.field, styles.flex]}>
                  <Text style={[styles.label, { color: colors.c }]}>Carbs (g)</Text>
                  <TextInput
                    value={quickC}
                    onChangeText={setQuickC}
                    keyboardType="number-pad"
                    placeholder="35"
                    placeholderTextColor={colors.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.raised,
                        borderColor: colors.lineStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>
                <View style={[styles.field, styles.flex]}>
                  <Text style={[styles.label, { color: colors.f }]}>Fat (g)</Text>
                  <TextInput
                    value={quickF}
                    onChangeText={setQuickF}
                    keyboardType="number-pad"
                    placeholder="10"
                    placeholderTextColor={colors.muted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.raised,
                        borderColor: colors.lineStrong,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>
              </View>

              <PriceInput
                label="Meal price"
                value={quickPrice}
                onChangeText={setQuickPrice}
              />

              <View style={styles.saveSwitchRow}>
                <Text style={[styles.saveSwitchLabel, { color: colors.ink }]}>
                  Save to My Foods
                </Text>
                <Switch
                  value={saveToMyFoods}
                  onValueChange={setSaveToMyFoods}
                  trackColor={{ false: colors.track, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <Pressable
                onPress={handleQuickAdd}
                style={({ pressed }) => [
                  styles.solidBtn,
                  {
                    backgroundColor: colors.brand,
                    opacity: pressed ? 0.88 : 1,
                    marginTop: 12,
                  },
                ]}
              >
                <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
                  Add to today
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {offlineReason ? (
                <View style={[styles.noticeBox, { borderColor: colors.warn }]}>
                  <Text style={[styles.noticeText, { color: colors.warn }]}>
                    Campus menus are unavailable right now, so this list is only what is already
                    on your phone. {offlineReason}
                  </Text>
                </View>
              ) : null}

              {searchLoading ? (
                <View style={styles.statusRow}>
                  <ActivityIndicator size="small" color={colors.brand} />
                  <Text style={[styles.statusText, { color: colors.muted }]}>
                    Searching campus dining…
                  </Text>
                </View>
              ) : searchTotal > 0 && query.trim().length > 0 ? (
                <Text style={[styles.statusText, { color: colors.muted }]}>
                  {searchTotal.toLocaleString()} {searchTotal === 1 ? 'dish' : 'dishes'} match
                  {searchTotal === 1 ? 'es' : ''} “{query.trim()}”
                  {state.profile.allergies.length > 0
                    ? `, excluding ${state.profile.allergies[0]}`
                    : ''}
                </Text>
              ) : null}

              {groupedSections.map((sec) => (
                <View key={sec.title} style={styles.sectionBlock}>
                  <View style={styles.mealH}>
                    <Text style={[styles.mealHTitle, { color: colors.ink }]}>{sec.title}</Text>
                    <Text style={[styles.mealHMeta, { color: colors.muted }]}>
                      {sec.items.length > 1 ? `${sec.items.length} results` : sec.meta}
                    </Text>
                  </View>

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
                    {sec.items.map((item, idx) => {
                      const isSel = selectedFood?.id === item.id;
                      const detail = foodDetails.get(item.id);
                      const caveat = detail ? macroCaveat(detail) : null;
                      const clashes = detail
                        ? allergenConflict(detail, state.profile.allergies)
                        : [];
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => selectFood(item)}
                          style={[
                            styles.resRow,
                            idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                            isSel && {
                              backgroundColor: colors.brandSoft,
                              borderLeftWidth: 3,
                              borderLeftColor: colors.brandText,
                            },
                          ]}
                        >
                          <View style={styles.resMeta}>
                            <Text
                              style={[styles.resName, { color: colors.ink }]}
                              numberOfLines={1}
                            >
                              {item.name}
                            </Text>
                            <Text style={[styles.resSub, { color: colors.muted }]}>
                              {item.baseUnit}
                              {item.source === 'Restaurants'
                                ? ` · ${item.location.split('·')[0].trim()}`
                                : ''}
                              {/* Most dining halls publish no nutrition at all,
                                  so these macros were inferred from the dish
                                  and its portion. Showing an inferred 551 kcal
                                  exactly like a measured one would be lying by
                                  omission. */}
                              {caveat ? ` · ${caveat}` : ''}
                            </Text>
                            {clashes.length > 0 ? (
                              <Text style={[styles.resWarn, { color: colors.bad }]}>
                                Contains {clashes.join(', ')}
                              </Text>
                            ) : null}
                            <View style={styles.mdots}>
                              <View style={styles.mdotItem}>
                                <View style={[styles.mdot, { backgroundColor: colors.p }]} />
                                <Text style={[styles.mdotText, { color: colors.muted }]}>
                                  {item.p}P
                                </Text>
                              </View>
                              <View style={styles.mdotItem}>
                                <View style={[styles.mdot, { backgroundColor: colors.f }]} />
                                <Text style={[styles.mdotText, { color: colors.muted }]}>
                                  {item.f}F
                                </Text>
                              </View>
                              <View style={styles.mdotItem}>
                                <View style={[styles.mdot, { backgroundColor: colors.c }]} />
                                <Text style={[styles.mdotText, { color: colors.muted }]}>
                                  {item.c}C
                                </Text>
                              </View>
                            </View>
                          </View>

                          <View style={styles.resKc}>
                            <View style={styles.resKcTop}>
                              <Text style={[styles.resKcVal, { color: colors.ink }]}>
                                {item.kcal}
                              </Text>
                              <Text style={[styles.resKcUnit, { color: colors.muted }]}>kcal</Text>
                            </View>
                            <PricePill amount={item.price} size="sm" tone="subtle" />
                          </View>

                          <AnimatedPlusButton
                            onPress={() => {
                              const hallLabel = item.location.split('·')[0].trim();
                              addFoodToToday({
                                name: item.name,
                                meta: `${formatTimeNow()} · ${hallLabel}`,
                                kcal: item.kcal,
                                p: item.p,
                                f: item.f,
                                c: item.c,
                                price: item.price,
                                accent: item.dominant,
                              });
                            }}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}

              {hasMore ? (
                <Pressable
                  onPress={loadMore}
                  disabled={loadingMore}
                  style={({ pressed }) => [
                    styles.moreBtn,
                    {
                      borderColor: colors.lineStrong,
                      backgroundColor: pressed ? colors.sunken : 'transparent',
                      opacity: loadingMore ? 0.6 : 1,
                    },
                  ]}
                >
                  {loadingMore ? (
                    <ActivityIndicator size="small" color={colors.brand} />
                  ) : (
                    <Text style={[styles.moreBtnText, { color: colors.brandText }]}>
                      Load more dishes
                    </Text>
                  )}
                </Pressable>
              ) : null}

              {groupedSections.length === 0 && !searchLoading ? (
                <View style={[styles.emptyBox, { borderColor: colors.lineStrong }]}>
                  <Text style={[styles.emptyText, { color: colors.muted }]}>
                    {query.trim()
                      ? `No dishes match “${query.trim()}”${
                          state.profile.allergies.length > 0
                            ? ` that are free of ${state.profile.allergies[0]}`
                            : ''
                        }. Switch to Quick add to log a custom item.`
                      : 'Nothing on the campus menus right now. Switch to Quick add to log a custom item.'}
                  </Text>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>

        {activeFilter !== 'Quick add' && selectedFood && sheetStats ? (
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.lineStrong,
              },
            ]}
          >
            <Pressable
              onPress={() => setSelectedFood(null)}
              style={[styles.grab, { backgroundColor: colors.lineStrong }]}
            />
            <View style={styles.sheetTop}>
              <View style={styles.flex}>
                <Text style={[styles.eyebrow, { color: colors.brandText }]}>
                  {selectedFood.location}
                </Text>
                <Text style={[styles.sheetName, { color: colors.ink }]} numberOfLines={1}>
                  {selectedFood.name}
                </Text>
              </View>
              <Pressable
                onPress={() => setSelectedFood(null)}
                style={[styles.smallIconBtn, { backgroundColor: colors.sunken }]}
              >
                <Icon name="close" size={15} color={colors.ink} />
              </Pressable>
            </View>

            {/* Where a dish's numbers came from, and what the kitchen did or
                did not say about allergens. The sheet is the last screen
                before this lands in the log, so it is the place to be explicit
                rather than the place to keep things tidy. */}
            {selectedDetail ? (
              <View style={styles.sheetNotes}>
                {macroCaveat(selectedDetail) ? (
                  <Text style={[styles.sheetNote, { color: colors.warn }]}>
                    {macroCaveat(selectedDetail)} — no nutrition is published for this dish, so
                    these macros are inferred from the dish and its portion.
                  </Text>
                ) : null}
                <Text
                  style={[
                    styles.sheetNote,
                    {
                      color:
                        allergenConflict(selectedDetail, state.profile.allergies).length > 0
                          ? colors.bad
                          : colors.muted,
                    },
                  ]}
                >
                  {allergenSummary(selectedDetail)}
                </Text>
                {selectedDetail.priceNote ? (
                  <Text style={[styles.sheetNote, { color: colors.muted }]}>
                    {selectedDetail.priceNote}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.controlsRow}>
              <QuantityStepper value={qty} onChange={setQty} unitLabel="qty" />

              <SegmentedControl
                options={[
                  { value: 0 as 0 | 1, label: selectedFood.baseUnit },
                  { value: 1 as 0 | 1, label: selectedFood.altUnit },
                ]}
                value={unitIdx}
                onChange={setUnitIdx}
              />
            </View>

            <View style={styles.bigKRow}>
              <View style={styles.bigKLeft}>
                <Text style={[styles.bigK, { color: colors.ink }]}>{sheetStats.kcal}</Text>
                <Text style={[styles.bigKUnit, { color: colors.muted }]}>kcal</Text>
              </View>
              <PricePill
                amount={sheetStats.price}
                size="lg"
                tone={editingSheetPrice || sheetStats.isPriceOverridden ? 'brand' : 'neutral'}
                editable
                onPress={() => {
                  if (!editingSheetPrice && customSheetPrice === null) {
                    setCustomSheetPrice(sheetStats.baseScaledPrice.toFixed(2));
                  }
                  setEditingSheetPrice((prev) => !prev);
                }}
              />
            </View>

            {editingSheetPrice ? (
              <View style={styles.sheetPriceEditor}>
                <PriceInput
                  label="Adjust price for this meal"
                  value={customSheetPrice ?? sheetStats.baseScaledPrice.toFixed(2)}
                  onChangeText={setCustomSheetPrice}
                  onReset={
                    sheetStats.isPriceOverridden
                      ? () => {
                          setCustomSheetPrice(null);
                          setEditingSheetPrice(false);
                        }
                      : undefined
                  }
                  resetLabel={`Reset (${formatPrice(sheetStats.baseScaledPrice)})`}
                />
              </View>
            ) : null}

            <View style={styles.mrowList}>
              {[
                { label: 'Protein', val: sheetStats.p, pct: sheetStats.pPct, color: colors.p },
                { label: 'Fat', val: sheetStats.f, pct: sheetStats.fPct, color: colors.f },
                { label: 'Carbs', val: sheetStats.c, pct: sheetStats.cPct, color: colors.c },
              ].map((m, idx) => (
                <View
                  key={m.label}
                  style={[
                    styles.mrow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                  ]}
                >
                  <View style={styles.mrowLab}>
                    <View style={[styles.dot, { backgroundColor: m.color }]} />
                    <Text style={[styles.mrowText, { color: colors.ink }]}>{m.label}</Text>
                  </View>
                  <View style={[styles.mrowTrack, { backgroundColor: colors.track }]}>
                    <View
                      style={[
                        styles.mrowFill,
                        { width: `${m.pct}%`, backgroundColor: m.color },
                      ]}
                    />
                  </View>
                  <Text style={[styles.mrowVal, { color: colors.ink }]}>{m.val} g</Text>
                </View>
              ))}
            </View>

            <View
              style={[
                styles.afterBox,
                { backgroundColor: sheetStats.over ? colors.badSoft : colors.sunken },
              ]}
            >
              <Text style={[styles.afterLabel, { color: colors.muted }]}>After adding</Text>
              <Text
                style={[
                  styles.afterVal,
                  { color: sheetStats.over ? colors.bad : colors.ink },
                ]}
              >
                {Math.abs(sheetStats.afterLeft).toLocaleString()} kcal{' '}
                {sheetStats.over ? 'over' : 'left'} · {formatPrice(sheetStats.afterSpend)} spent
              </Text>
            </View>

            <Pressable
              onPress={handleLogSelected}
              style={({ pressed }) => [
                styles.solidBtn,
                { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>
                Add to today ({sheetStats.kcal} kcal · {formatPrice(sheetStats.price)})
              </Text>
            </Pressable>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 14,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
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
    paddingVertical: 10,
    fontFamily: FONTS.regular,
    fontSize: 14.5,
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
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13.5,
  },
  sectionBlock: {
    gap: 4,
  },
  mealH: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  mealHTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  mealHMeta: {
    fontFamily: FONTS.medium,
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
    minHeight: 64,
  },
  resMeta: {
    flex: 1,
    minWidth: 0,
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
    fontVariant: ['tabular-nums'],
  },
  resKc: {
    alignItems: 'flex-end',
    gap: 4,
  },
  resKcTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  resKcVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  resKcUnit: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  plusCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetNotes: {
    gap: 4,
    marginBottom: 10,
  },
  sheetNote: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  noticeBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    marginBottom: 12,
  },
  noticeText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  statusText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    marginBottom: 10,
  },
  resWarn: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    marginTop: 2,
  },
  moreBtn: {
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  moreBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 16,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  quickCard: {
    borderRadius: RADII.lg,
    padding: 16,
    gap: 12,
  },
  quickTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
  },
  quickSub: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  saveSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  saveSwitchLabel: {
    fontFamily: FONTS.medium,
    fontSize: 14.5,
  },
  sheet: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 16,
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  eyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 11.5,
    textTransform: 'uppercase',
    letterSpacing: 0.65,
  },
  sheetName: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    marginTop: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  qtyNum: {
    minWidth: 42,
    textAlign: 'center',
    fontFamily: FONTS.semiBold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  seg: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.pill,
    gap: 2,
  },
  segBtn: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    justifyContent: 'center',
  },
  segText: {
    fontSize: 13,
  },
  bigKRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
    marginBottom: 6,
  },
  bigKLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  sheetPriceEditor: {
    marginTop: 6,
    marginBottom: 8,
  },
  bigK: {
    fontFamily: FONTS.semiBold,
    fontSize: 40,
    letterSpacing: -1.4,
    fontVariant: ['tabular-nums'],
  },
  bigKUnit: {
    fontFamily: FONTS.regular,
    fontSize: 14,
  },
  mrowList: {
    marginBottom: 10,
  },
  mrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 7,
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
    fontSize: 13,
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
    fontVariant: ['tabular-nums'],
  },
  afterBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 12,
  },
  afterLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
  },
  afterVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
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
