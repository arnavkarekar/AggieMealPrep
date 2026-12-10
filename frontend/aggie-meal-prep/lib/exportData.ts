/**
 * Export everything the app holds about the signed-in user, as one JSON file
 * handed to the system share sheet.
 *
 * Why it exists: the More screen offered "Export data" and showed an alert
 * describing a file it never produced. A macro log is months of someone's
 * effort — being able to walk away with it is the difference between a tool and
 * a hostage situation.
 *
 * Written against the SDK 58 `File`/`Paths` API rather than the deprecated
 * `expo-file-system/legacy` functions. The file goes in the cache directory:
 * the OS may clear it, which is exactly right for something whose only job is
 * to be shared once.
 */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { PersistedAppState } from '@/store/types';

export interface ExportResult {
  status: 'shared' | 'written' | 'unsupported';
  /** Where the file landed, for the "written" case. */
  uri?: string;
  /** Entry count, so the caller can say what was exported. */
  entries: number;
}

interface ExportEnvelope {
  app: 'AggieMealPrep';
  schema: 1;
  exportedAt: string;
  profile: PersistedAppState['profile'];
  strategy: PersistedAppState['strategy'];
  logDays: PersistedAppState['logDays'];
  customFoods: PersistedAppState['customFoods'];
  weightSeries: PersistedAppState['weightSeries'];
}

function buildEnvelope(state: PersistedAppState): ExportEnvelope {
  return {
    app: 'AggieMealPrep',
    // Versioned so a future import can tell what it is reading.
    schema: 1,
    exportedAt: new Date().toISOString(),
    profile: state.profile,
    strategy: state.strategy,
    logDays: state.logDays,
    customFoods: state.customFoods,
    weightSeries: state.weightSeries,
  };
}

function fileName(now: Date = new Date()): string {
  const stamp = now.toISOString().slice(0, 10);
  return `aggiemealprep-export-${stamp}.json`;
}

export async function exportAppState(state: PersistedAppState): Promise<ExportResult> {
  const envelope = buildEnvelope(state);
  const entries = state.logDays.reduce((total, day) => total + day.items.length, 0);
  const contents = JSON.stringify(envelope, null, 2);

  // The web build cannot share a local file by URI, so it takes the browser
  // download path instead of pretending to share.
  if (Platform.OS === 'web') {
    return { status: 'unsupported', entries };
  }

  const file = new File(Paths.cache, fileName());
  // create() throws if the file is already there, which it will be on a second
  // export in the same day; overwriting is the intent either way.
  if (file.exists) file.delete();
  file.create();
  await file.write(contents);

  if (!(await Sharing.isAvailableAsync())) {
    return { status: 'written', uri: file.uri, entries };
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export AggieMealPrep data',
    UTI: 'public.json',
  });

  return { status: 'shared', uri: file.uri, entries };
}
