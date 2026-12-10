/**
 * The search behind the Add Food screen.
 *
 * Campus dishes come from `/api/dining/foods/`, which holds roughly a thousand
 * curated items — far too many to ship in the bundle and re-filter on every
 * keystroke, which is what the seed catalogue did. The user's own saved foods
 * stay local, because those are already in app state and a round trip to list
 * eight of them would be silly.
 *
 * Three things this hook exists to get right:
 *
 * - **Debounce and cancel.** A keystroke supersedes the request before it, so
 *   the in-flight one is aborted rather than left to land out of order.
 * - **Offline is not empty.** With no network the hook falls back to whatever
 *   is already in app state and says so, instead of showing "no results" to
 *   someone standing in a dining hall with no signal.
 * - **Pagination that survives a new query.** `loadMore` appends; a change of
 *   query or filter starts again from offset zero.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import {
  searchDiningFoods,
  type DiningFood,
  type FoodSearchOptions,
} from '@/store/dining';
import type { FoodItem, FoodSource } from '@/store/types';

/** Long enough to skip the middle of a word, short enough to feel live. */
const DEBOUNCE_MS = 250;

const PAGE_SIZE = 30;

export type FoodFilter = 'All' | FoodSource | 'Quick add';

export interface FoodSection {
  title: string;
  meta: string;
  items: FoodItem[];
}

export interface FoodSearchResult {
  sections: FoodSection[];
  /** The curated extras, by food id, for whatever the list wants to label. */
  details: Map<string, DiningFood>;
  loading: boolean;
  /** True while a `loadMore` page is in flight, as opposed to a fresh search. */
  loadingMore: boolean;
  hasMore: boolean;
  loadMore: () => void;
  /** Set when the catalogue could not be reached; the list is local-only. */
  offlineReason: string | null;
  total: number;
}

function sectionise(items: FoodItem[]): FoodSection[] {
  const map = new Map<string, FoodSection>();
  for (const item of items) {
    const existing = map.get(item.section);
    if (existing) {
      existing.items = [...existing.items, item];
    } else {
      map.set(item.section, { title: item.section, meta: item.sectionMeta, items: [item] });
    }
  }
  return [...map.values()];
}

function matchesLocally(item: FoodItem, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return (
    item.name.toLowerCase().includes(needle) ||
    item.location.toLowerCase().includes(needle) ||
    item.section.toLowerCase().includes(needle)
  );
}

export function useFoodSearch(options: {
  query: string;
  filter: FoodFilter;
  /** The user's saved foods, from app state. */
  customFoods: FoodItem[];
  /** Local fallback for when the catalogue cannot be reached. */
  fallbackCatalogue: FoodItem[];
  /** Excluded from results entirely, when the user has set allergies. */
  excludeAllergen?: string;
}): FoodSearchResult {
  const { query, filter, customFoods, fallbackCatalogue, excludeAllergen } = options;

  const [remote, setRemote] = useState<DiningFood[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offlineReason, setOfflineReason] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);

  const trimmed = query.trim();
  // 'Quick add' is a form, not a search, and 'My Foods' lives in app state, so
  // neither needs the network at all.
  const wantsRemote = filter !== 'Quick add' && filter !== 'My Foods';
  const source: FoodSource | undefined =
    filter === 'Dining halls' || filter === 'Restaurants' ? filter : undefined;

  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const run = useCallback(
    async (nextOffset: number, mode: 'replace' | 'append') => {
      if (!wantsRemote) {
        setRemote([]);
        setTotal(0);
        setOfflineReason(null);
        return;
      }
      const id = ++requestId.current;
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;

      if (mode === 'append') setLoadingMore(true);
      else setLoading(true);

      const params: FoodSearchOptions = {
        q: trimmed || undefined,
        source,
        excludeAllergen,
        limit: PAGE_SIZE,
        offset: nextOffset,
        // Yesterday's dishes still answer "what are the macros in this", but
        // what is on a menu today should come first in a list you are using to
        // log lunch.
        onMenu: trimmed ? undefined : true,
      };

      try {
        const page = await searchDiningFoods(params, ac.signal);
        if (id !== requestId.current) return; // a later keystroke won
        setRemote((prev) => (mode === 'append' ? [...prev, ...page.results] : page.results));
        setTotal(page.count);
        setOffset(nextOffset);
        setOfflineReason(null);
      } catch (error) {
        if (id !== requestId.current) return;
        if (error instanceof ApiError && error.isTransient) {
          setOfflineReason(error.message);
        } else if (error instanceof ApiError) {
          setOfflineReason(error.message);
        } else if (!ac.signal.aborted) {
          setOfflineReason('Could not load campus menus.');
        }
        if (mode === 'replace') {
          setRemote([]);
          setTotal(0);
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [wantsRemote, trimmed, source, excludeAllergen]
  );

  useEffect(() => {
    if (!wantsRemote) {
      setRemote([]);
      setTotal(0);
      setOfflineReason(null);
      return;
    }
    const timer = setTimeout(() => {
      run(0, 'replace');
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // `run` already closes over every input that should restart the search.
  }, [run, wantsRemote]);

  // Abort whatever is in flight when the screen goes away.
  useEffect(() => () => controller.current?.abort(), []);

  const loadMore = useCallback(() => {
    if (loading || loadingMore) return;
    if (remote.length >= total) return;
    run(remote.length, 'append');
  }, [loading, loadingMore, remote.length, total, run]);

  const details = useMemo(() => {
    const map = new Map<string, DiningFood>();
    for (const food of remote) map.set(food.id, food);
    return map;
  }, [remote]);

  const sections = useMemo(() => {
    const own = customFoods.filter((item) => matchesLocally(item, trimmed));

    if (filter === 'My Foods') return sectionise(own);
    if (filter === 'Quick add') return [];

    // Offline, or the catalogue refused: show what is already on the device so
    // the screen is still usable, rather than an empty list that reads as
    // "there is no food".
    const campus: FoodItem[] =
      offlineReason && remote.length === 0
        ? fallbackCatalogue.filter(
            (item) =>
              matchesLocally(item, trimmed) &&
              (!source || item.source === source) &&
              item.source !== 'My Foods'
          )
        : remote;

    const combined = filter === 'All' ? [...campus, ...own] : campus;
    return sectionise(combined);
  }, [filter, customFoods, trimmed, remote, offlineReason, fallbackCatalogue, source]);

  return {
    sections,
    details,
    loading,
    loadingMore,
    hasMore: wantsRemote && remote.length < total,
    loadMore,
    offlineReason: wantsRemote ? offlineReason : null,
    total,
  };
}
