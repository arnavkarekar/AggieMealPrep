import React, { useMemo, useState } from 'react';
import {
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
import { FoodLogEntry, MacroAccent } from '@/store/types';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SyncBanner } from '@/components/ui/SyncBanner';
import { Icon } from '@/components/ui/Icons';
import { PricePill } from '@/components/ui/PricePill';
import { PriceInput } from '@/components/ui/PriceInput';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { monthLabel } from '@/store/calendar';

export default function FoodLogScreen() {
  const { colors, mode } = useTheme();
  const { state, removeFoodEntry, updateFoodEntryPrice } = useAppState();
  const { refreshControl } = usePullToRefresh();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{ dayId: string; entry: FoodLogEntry } | null>(null);
  const [editingPrice, setEditingPrice] = useState(false);
  const [draftPrice, setDraftPrice] = useState('');

  const getAccentColor = (accent: MacroAccent) => {
    switch (accent) {
      case 'k':
        return colors.k;
      case 'p':
        return colors.p;
      case 'f':
        return colors.f;
      case 'c':
        return colors.c;
      default:
        return colors.brand;
    }
  };

  const filteredDays = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.logDays
      .map((day) => {
        const dayMatch = `${day.dayNum} ${day.dow}`.toLowerCase().includes(q);
        const items = q
          ? day.items.filter(
              (it) =>
                dayMatch ||
                it.name.toLowerCase().includes(q) ||
                it.meta.toLowerCase().includes(q)
            )
          : day.items;
        return { ...day, items };
      })
      .filter((day) => !q || day.items.length > 0);
  }, [state.logDays, query]);

  const openEntry = (dayId: string, entry: FoodLogEntry) => {
    setSelected({ dayId, entry });
    setEditingPrice(false);
    setDraftPrice((entry.price ?? 0).toFixed(2));
  };

  const handleSavePrice = () => {
    if (!selected) return;
    const parsed = parseFloat(draftPrice);
    const nextPrice =
      Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 0;
    updateFoodEntryPrice(selected.dayId, selected.entry.id, nextPrice);
    setSelected({
      ...selected,
      entry: { ...selected.entry, price: nextPrice },
    });
    setEditingPrice(false);
  };

  const handleDeleteSelected = () => {
    if (!selected) return;
    removeFoodEntry(selected.dayId, selected.entry.id);
    setSelected(null);
    setEditingPrice(false);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader eyebrow={monthLabel(state.logDays)} title="Food Log" />

        <SyncBanner />

        <View style={styles.body}>
          <View style={[styles.searchPlain, { borderBottomColor: colors.lineStrong }]}>
            <Icon name="search" size={18} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Jump to a date or meal…"
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Icon name="close" size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          {filteredDays.length === 0 ? (
            <View style={[styles.emptyBox, { borderColor: colors.lineStrong }]}>
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                No meals match &quot;{query}&quot;. Try &quot;Duncan&quot;, &quot;Sbisa&quot;, or a
                day number.
              </Text>
            </View>
          ) : (
            <View style={styles.rail}>
              {filteredDays.map((day, idx) => {
                const isLast = idx === filteredDays.length - 1;
                const dayKcal = day.items.reduce((sum, it) => sum + it.kcal, 0);
                const daySpend = day.items.reduce((sum, it) => sum + (it.price ?? 0), 0);
                return (
                  <View key={day.id} style={styles.railDay}>
                    <View style={styles.dateCol}>
                      <Text
                        style={[
                          styles.dayNum,
                          { color: day.today ? colors.brandText : colors.ink },
                        ]}
                      >
                        {day.dayNum}
                      </Text>
                      <Text style={[styles.dow, { color: colors.muted }]}>{day.dow}</Text>
                      {!isLast ? (
                        <View
                          style={[styles.railLine, { backgroundColor: colors.lineStrong }]}
                        />
                      ) : null}
                    </View>

                    <View style={styles.eventsCol}>
                      {day.items.length > 0 ? (
                        <View style={styles.daySummaryRow}>
                          <Text style={[styles.daySummaryText, { color: colors.muted }]}>
                            {dayKcal.toLocaleString()} kcal
                          </Text>
                          <PricePill amount={daySpend} size="sm" tone="brand" />
                        </View>
                      ) : null}
                      {day.items.length === 0 ? (
                        <View style={[styles.emptyBox, { borderColor: colors.lineStrong }]}>
                          <Text style={[styles.emptyText, { color: colors.muted }]}>
                            No foods logged yet for {day.dow} {day.dayNum}.
                          </Text>
                        </View>
                      ) : (
                        day.items.map((item) => (
                          <Pressable
                            key={item.id}
                            onPress={() => openEntry(day.id, item)}
                            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                              styles.railCard,
                              {
                                backgroundColor: pressed
                                  ? colors.brandSoft
                                  : hovered
                                    ? colors.raised
                                    : colors.surface,
                                borderLeftColor: getAccentColor(item.accent),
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
                              mode === 'light' && styles.cardShadow,
                            ]}
                          >
                            <View style={styles.itemMeta}>
                              <Text
                                style={[styles.itemName, { color: colors.ink }]}
                                numberOfLines={1}
                              >
                                {item.name}
                              </Text>
                              <Text
                                style={[styles.itemSub, { color: colors.muted }]}
                                numberOfLines={1}
                              >
                                {item.meta}
                              </Text>
                            </View>
                            <View style={styles.kcCol}>
                              <View style={styles.kcTop}>
                                <Text style={[styles.kcVal, { color: colors.ink }]}>
                                  {item.kcal}
                                </Text>
                                <Text style={[styles.kcUnit, { color: colors.muted }]}>kcal</Text>
                              </View>
                              <PricePill amount={item.price ?? 0} size="sm" tone="subtle" />
                            </View>
                          </Pressable>
                        ))
                      )}

                      {day.today ? (
                        <Pressable
                          onPress={() => router.push('/add-food')}
                          style={({ pressed }) => [
                            styles.addTodayBtn,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.lineStrong,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}
                        >
                          <Icon name="plus" size={15} color={colors.ink} />
                          <Text style={[styles.addTodayText, { color: colors.ink }]}>
                            Add food to today
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
          {selected ? (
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
              <View style={styles.sheetTopRow}>
                <Text style={[styles.sheetEyebrow, { color: colors.brandText }]}>
                  {selected.entry.meta}
                </Text>
                <PricePill
                  amount={selected.entry.price ?? 0}
                  size="md"
                  tone="brand"
                  editable
                  onPress={() => {
                    setDraftPrice((selected.entry.price ?? 0).toFixed(2));
                    setEditingPrice((prev) => !prev);
                  }}
                />
              </View>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                {selected.entry.name}
              </Text>

              {editingPrice ? (
                <View style={styles.priceEditBox}>
                  <PriceInput
                    label="Update meal price"
                    value={draftPrice}
                    onChangeText={setDraftPrice}
                  />
                  <Pressable
                    onPress={handleSavePrice}
                    style={({ pressed }) => [
                      styles.savePriceBtn,
                      { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
                    ]}
                  >
                    <Text style={[styles.closeSheetText, { color: colors.brandInk }]}>
                      Save price
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={[styles.macroSummary, { backgroundColor: colors.sunken }]}>
                <View style={styles.macroPill}>
                  <Text style={[styles.macroNum, { color: colors.ink }]}>
                    {selected.entry.kcal}
                  </Text>
                  <Text style={[styles.macroLbl, { color: colors.muted }]}>kcal</Text>
                </View>
                <View style={styles.macroPill}>
                  <Text style={[styles.macroNum, { color: colors.p }]}>{selected.entry.p}g</Text>
                  <Text style={[styles.macroLbl, { color: colors.muted }]}>Protein</Text>
                </View>
                <View style={styles.macroPill}>
                  <Text style={[styles.macroNum, { color: colors.c }]}>{selected.entry.c}g</Text>
                  <Text style={[styles.macroLbl, { color: colors.muted }]}>Carbs</Text>
                </View>
                <View style={styles.macroPill}>
                  <Text style={[styles.macroNum, { color: colors.f }]}>{selected.entry.f}g</Text>
                  <Text style={[styles.macroLbl, { color: colors.muted }]}>Fat</Text>
                </View>
              </View>

              <View style={styles.sheetActions}>
                <Pressable
                  onPress={handleDeleteSelected}
                  style={({ pressed }) => [
                    styles.dangerBtn,
                    {
                      borderColor: colors.bad,
                      backgroundColor: pressed ? colors.badSoft : 'transparent',
                    },
                  ]}
                >
                  <Icon name="trash" size={16} color={colors.bad} />
                  <Text style={[styles.dangerBtnText, { color: colors.bad }]}>Remove entry</Text>
                </Pressable>
                <Pressable
                  onPress={() => setSelected(null)}
                  style={[styles.closeSheetBtn, { backgroundColor: colors.brand }]}
                >
                  <Text style={[styles.closeSheetText, { color: colors.brandInk }]}>Done</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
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
  searchPlain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONTS.regular,
    fontSize: 14.5,
    paddingVertical: 2,
  },
  rail: {
    gap: 0,
  },
  railDay: {
    flexDirection: 'row',
    gap: 14,
  },
  dateCol: {
    width: 42,
    alignItems: 'center',
    paddingTop: 2,
  },
  dayNum: {
    fontFamily: FONTS.displayBold,
    fontSize: 19,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  dow: {
    fontFamily: FONTS.medium,
    fontSize: 10.5,
  },
  railLine: {
    width: 2,
    flex: 1,
    marginTop: 6,
    marginBottom: 4,
    borderRadius: 1,
  },
  eventsCol: {
    flex: 1,
    gap: 8,
    paddingBottom: 18,
  },
  daySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    paddingTop: 2,
  },
  daySummaryText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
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
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  cardShadow: Platform.select({
    ios: {
      shadowColor: '#111111',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: { elevation: 1 },
    default: {},
  }),
  itemMeta: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
  },
  itemSub: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    marginTop: 2,
  },
  kcCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  kcTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  kcVal: {
    fontFamily: FONTS.semiBold,
    fontSize: 13.5,
    fontVariant: ['tabular-nums'],
  },
  kcUnit: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
  },
  addTodayBtn: {
    minHeight: 40,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  addTodayText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 14,
  },
  emptyText: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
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
  sheetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  priceEditBox: {
    gap: 10,
    marginBottom: 16,
  },
  savePriceBtn: {
    minHeight: 42,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sheetTitle: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    marginTop: 4,
    marginBottom: 16,
  },
  macroSummary: {
    flexDirection: 'row',
    borderRadius: RADII.md,
    paddingVertical: 14,
    marginBottom: 18,
  },
  macroPill: {
    flex: 1,
    alignItems: 'center',
  },
  macroNum: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  macroLbl: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 2,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dangerBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
  },
  closeSheetBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeSheetText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14.5,
  },
});
