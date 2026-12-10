/**
 * Browse a dining hall's published menu, by period and station.
 *
 * The app could search for a dish by name but never answer the question a
 * student actually asks at 11:40: *what is Sbisa serving right now?* Search
 * needs you to already know the answer.
 *
 * Everything on screen is the curated menu from `/api/dining/menus/`, so the
 * same honesty rules apply here as in Add Food: an estimated macro says it is
 * estimated, and an empty allergen list is reported as "not published" rather
 * than as safe.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Icon } from '@/components/ui/Icons';
import { PricePill } from '@/components/ui/PricePill';
import { FilterChip } from '@/components/ui/FilterChips';
import { AnimatedPlusButton } from '@/components/ui/AnimatedPlusButton';
import {
  allergenConflict,
  allergenSummary,
  fetchMenu,
  macroCaveat,
  type DiningFood,
  type MenuLocation,
  type MenuResponse,
} from '@/store/dining';
import { hapticSelect } from '@/utils/haptics';

export default function MenusScreen() {
  const { colors, mode } = useTheme();
  const { state, addFoodToToday } = useAppState();
  const router = useRouter();

  const [locations, setLocations] = useState<MenuLocation[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [locationIdx, setLocationIdx] = useState(0);
  const [period, setPeriod] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Apply a fetched menu.
   *
   * Kept separate from the fetch so every state write happens in a promise
   * callback rather than in an effect body — React Compiler rejects the latter,
   * and the split is clearer anyway: one function talks to the network, one
   * decides what the screen shows.
   */
  const apply = useCallback((response: MenuResponse) => {
    // A location whose "menu" turned out to be a drinks list has no food
    // periods left after curation; showing it would be an empty tab with no
    // explanation of why.
    const usable = response.locations.filter((loc) => loc.periods.length > 0);
    setLocations(usable);
    setDate(response.date);
    setError(null);
    setLocationIdx((prev) => (prev < usable.length ? prev : 0));
  }, []);

  const fail = useCallback((err: unknown) => {
    setError(err instanceof Error ? err.message : 'Could not load the menus.');
  }, []);

  useEffect(() => {
    let active = true;
    // `loading` starts true, so there is nothing to set on the way in; every
    // later reload comes from pull-to-refresh, which has its own indicator.
    fetchMenu()
      .then((response) => {
        if (active) apply(response);
      })
      .catch((err) => {
        if (active) fail(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [apply, fail]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      apply(await fetchMenu());
    } catch (err) {
      fail(err);
    } finally {
      setRefreshing(false);
    }
  }, [apply, fail]);

  const location = locations[locationIdx];

  // Default to the first period the hall publishes, and follow the hall when
  // the user switches to one that does not serve the period they were reading.
  const periodNames = useMemo(
    () => (location ? location.periods.map((p) => p.name) : []),
    [location]
  );
  const activePeriod = useMemo(() => {
    if (!location) return null;
    const wanted = period && periodNames.includes(period) ? period : periodNames[0];
    return location.periods.find((p) => p.name === wanted) ?? location.periods[0] ?? null;
  }, [location, period, periodNames]);

  const dateLabel = useMemo(() => {
    if (!date) return 'Campus dining';
    const [year, month, day] = date.split('-').map((part) => parseInt(part, 10));
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
  }, [date]);

  const logItem = (item: DiningFood) => {
    const hall = item.location.split('·')[0].trim();
    const now = new Date().toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    addFoodToToday({
      name: item.name,
      meta: `${now} · ${hall}`,
      kcal: item.kcal,
      p: item.p,
      f: item.f,
      c: item.c,
      price: item.price,
      accent: item.dominant,
    });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
            colors={[colors.brand]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <ScreenHeader
          eyebrow={dateLabel}
          title="Today's menus"
          right={
            <Pressable
              onPress={() => router.back()}
              style={[styles.closeBtn, { backgroundColor: colors.sunken }]}
              accessibilityLabel="Close"
            >
              <Icon name="close" size={16} color={colors.ink} />
            </Pressable>
          }
        />

        <View style={styles.body}>
          {loading ? (
            <View style={styles.centre}>
              <ActivityIndicator color={colors.brand} />
              <Text style={[styles.muted, { color: colors.muted }]}>Loading campus menus…</Text>
            </View>
          ) : error ? (
            <View style={[styles.box, { borderColor: colors.warn }]}>
              <Text style={[styles.muted, { color: colors.warn }]}>{error}</Text>
              <Text style={[styles.muted, { color: colors.muted }]}>
                Menus need a connection — pull down to try again.
              </Text>
            </View>
          ) : locations.length === 0 ? (
            <View style={[styles.box, { borderColor: colors.lineStrong }]}>
              <Text style={[styles.muted, { color: colors.muted }]}>
                Nothing is published for {dateLabel}. Dine On Campus usually posts the day&apos;s
                menus overnight.
              </Text>
            </View>
          ) : (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {locations.map((loc, idx) => (
                  <FilterChip
                    key={loc.locationId}
                    label={loc.name.replace(/\s*\([^)]*\)\s*$/, '')}
                    selected={idx === locationIdx}
                    onPress={() => {
                      hapticSelect();
                      setLocationIdx(idx);
                      setPeriod(null);
                    }}
                  />
                ))}
              </ScrollView>

              {periodNames.length > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {periodNames.map((name) => (
                    <FilterChip
                      key={name}
                      label={name}
                      selected={activePeriod?.name === name}
                      onPress={() => {
                        hapticSelect();
                        setPeriod(name);
                      }}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {location?.allYouCareToEat ? (
                <Text style={[styles.muted, { color: colors.muted }]}>
                  All-you-care-to-eat, so the prices below are a modelled share of a meal swipe,
                  not a till price.
                </Text>
              ) : null}

              {activePeriod?.stations.map((station) => (
                <View key={station.name} style={styles.stationBlock}>
                  <View style={styles.stationHead}>
                    <Text style={[styles.stationTitle, { color: colors.ink }]}>
                      {station.name}
                    </Text>
                    <Text style={[styles.stationMeta, { color: colors.muted }]}>
                      {station.items.length} {station.items.length === 1 ? 'dish' : 'dishes'}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.surface,
                        borderColor: mode === 'light' ? colors.line : 'transparent',
                        borderWidth: mode === 'light' ? 1 : 0,
                      },
                    ]}
                  >
                    {station.items.map((item, idx) => {
                      const caveat = macroCaveat(item);
                      const clashes = allergenConflict(item, state.profile.allergies);
                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.row,
                            idx > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
                          ]}
                        >
                          <View style={styles.rowMain}>
                            <Text style={[styles.rowName, { color: colors.ink }]}>
                              {item.name}
                            </Text>
                            <Text style={[styles.rowSub, { color: colors.muted }]}>
                              {item.baseUnit}
                              {caveat ? ` · ${caveat}` : ''}
                            </Text>
                            {clashes.length > 0 ? (
                              <Text style={[styles.rowWarn, { color: colors.bad }]}>
                                Contains {clashes.join(', ')}
                              </Text>
                            ) : (
                              <Text style={[styles.rowSub, { color: colors.muted }]}>
                                {allergenSummary(item)}
                              </Text>
                            )}
                            {item.tags.length > 0 ? (
                              <Text style={[styles.rowTags, { color: colors.brandText }]}>
                                {item.tags.join(' · ')}
                              </Text>
                            ) : null}
                          </View>

                          <View style={styles.rowRight}>
                            <Text style={[styles.rowKcal, { color: colors.ink }]}>
                              {item.kcal ? Math.round(item.kcal) : '—'}
                            </Text>
                            <Text style={[styles.rowKcalUnit, { color: colors.muted }]}>kcal</Text>
                            <PricePill amount={item.price} size="sm" tone="subtle" />
                          </View>

                          <AnimatedPlusButton onPress={() => logItem(item)} />
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  body: { paddingHorizontal: 14, paddingTop: 8, gap: 14 },
  centre: { alignItems: 'center', gap: 10, paddingVertical: 48 },
  box: { borderWidth: 1, borderRadius: RADII.md, padding: 14, gap: 6 },
  muted: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  chipsRow: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stationBlock: { gap: 8 },
  stationHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  stationTitle: { fontFamily: FONTS.displayBold, fontSize: 16, letterSpacing: -0.2 },
  stationMeta: { fontFamily: FONTS.medium, fontSize: 12 },
  card: { borderRadius: RADII.lg, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  rowMain: { flex: 1, gap: 2 },
  rowName: { fontFamily: FONTS.semiBold, fontSize: 14 },
  rowSub: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 16 },
  rowWarn: { fontFamily: FONTS.semiBold, fontSize: 12 },
  rowTags: { fontFamily: FONTS.medium, fontSize: 11 },
  rowRight: { alignItems: 'flex-end', gap: 2 },
  rowKcal: { fontFamily: FONTS.displayBold, fontSize: 16 },
  rowKcalUnit: { fontFamily: FONTS.medium, fontSize: 10 },
});
