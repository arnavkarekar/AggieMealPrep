/**
 * A thin strip saying what the write queue is doing, and nothing when it has
 * nothing to say.
 *
 * It exists because the app is deliberately dishonest about one thing: a meal
 * logged with no signal is written locally and shown as done, which is correct
 * — the user did log it — but leaves them no way to know it has not reached the
 * server yet. This is that way.
 *
 * Deliberately not a blocking dialog, a toast, or a spinner over the content.
 * Nothing here needs the user to act: the queue retries on its own, and the
 * only state that wants attention is a write that has been given up on.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { Icon } from '@/components/ui/Icons';

export function SyncBanner() {
  const { colors } = useTheme();
  const { syncState, remoteError, refresh } = useAppState();

  const failed = syncState.failed.length;
  const pending = syncState.pending;

  // Nothing queued, nothing failed, and the last read worked: say nothing.
  if (failed === 0 && pending === 0 && !remoteError) return null;

  const { tone, message, action } = (() => {
    if (failed > 0) {
      return {
        tone: colors.bad,
        message:
          failed === 1
            ? 'One change could not be saved to your account.'
            : `${failed} changes could not be saved to your account.`,
        action: 'Retry',
      };
    }
    if (pending > 0) {
      return {
        tone: colors.warn,
        message:
          syncState.status === 'offline'
            ? pending === 1
              ? 'Offline — 1 change is saved on this phone and will sync.'
              : `Offline — ${pending} changes are saved on this phone and will sync.`
            : pending === 1
              ? 'Saving 1 change…'
              : `Saving ${pending} changes…`,
        action: syncState.status === 'offline' ? 'Try now' : null,
      };
    }
    return {
      tone: colors.muted,
      message: 'Showing your last synced data — the server could not be reached.',
      action: 'Retry',
    };
  })();

  return (
    <View style={[styles.wrap, { borderColor: tone, backgroundColor: colors.surface }]}>
      <Icon name="units" size={14} color={tone} />
      <Text style={[styles.text, { color: tone }]} numberOfLines={2}>
        {message}
      </Text>
      {action ? (
        <Pressable
          onPress={() => {
            refresh().catch(() => {});
          }}
          style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={[styles.btnText, { color: tone }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginHorizontal: 14,
    marginBottom: 10,
  },
  text: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  btn: { paddingHorizontal: 6, paddingVertical: 2 },
  btnText: { fontFamily: FONTS.semiBold, fontSize: 12 },
});
