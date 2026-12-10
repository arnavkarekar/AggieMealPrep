/**
 * "Re-fit my targets from what I actually logged."
 *
 * The README's promise is that targets adapt weekly from logged weight and
 * intake. The server does that maths — a least-squares trend through four
 * weeks of weigh-ins against mean intake on genuinely logged days — but until
 * now nothing asked it to, so the promise was just an estimate from a formula
 * that never improved.
 *
 * The card is as interested in a refusal as in a success. The server declines
 * on thin data rather than guessing, and saying *why* ("six weigh-ins, you have
 * two") is the only thing that tells a user what to do about it. A silent
 * no-op would read as a broken button.
 */

import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { adaptStrategy, type AdaptationOutcome } from '@/store/remote';
import { useAppState } from '@/store/AppContext';
import { hapticSuccess } from '@/utils/haptics';

export function AdaptCard() {
  const { colors } = useTheme();
  const { updateStrategy } = useAppState();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<AdaptationOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await adaptStrategy();
      setOutcome(result);
      if (result.applied) {
        // The server already stored it; this brings local state into line
        // without a second round trip.
        updateStrategy({ expenditure: result.newExpenditure });
        hapticSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  };

  const summary = (() => {
    if (error) return { tone: colors.bad, text: error };
    if (!outcome) return null;
    if (outcome.applied) {
      const direction = outcome.newExpenditure > outcome.previousExpenditure ? 'up' : 'down';
      return {
        tone: colors.good,
        text: `Expenditure moved ${direction} from ${outcome.previousExpenditure.toLocaleString()} to ${outcome.newExpenditure.toLocaleString()} kcal/day, from ${outcome.weighInCount} weigh-ins and ${outcome.intakeDayCount} logged days. Your target is now ${outcome.plan.target.toLocaleString()}.`,
      };
    }
    return { tone: colors.muted, text: outcome.note };
  })();

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: colors.ink }]}>Re-fit from my own data</Text>
      <Text style={[styles.sub, { color: colors.muted }]}>
        Your expenditure started as a formula estimate. With about two weeks of weigh-ins and
        logged meals it can be re-fitted from what actually happened — which is a better guess,
        not a measurement.
      </Text>

      <Pressable
        onPress={run}
        disabled={busy}
        style={({ pressed }) => [
          styles.btn,
          {
            borderColor: colors.lineStrong,
            backgroundColor: pressed ? colors.brandSoft : 'transparent',
            opacity: busy ? 0.6 : 1,
          },
        ]}
      >
        <Text style={[styles.btnText, { color: colors.brandText }]}>
          {busy ? 'Working it out…' : 'Re-fit my targets'}
        </Text>
      </Pressable>

      {summary ? (
        <Text style={[styles.result, { color: summary.tone }]}>{summary.text}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  title: { fontFamily: FONTS.displayBold, fontSize: 16, letterSpacing: -0.2 },
  sub: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 18 },
  btn: {
    minHeight: 44,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  btnText: { fontFamily: FONTS.semiBold, fontSize: 14 },
  result: { fontFamily: FONTS.medium, fontSize: 12, lineHeight: 17 },
});
