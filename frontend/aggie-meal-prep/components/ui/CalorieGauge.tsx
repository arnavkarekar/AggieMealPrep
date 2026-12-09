import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';

interface CalorieGaugeProps {
  eaten: number;
  target: number;
}

// Arc geometry: r=90, sweep=270deg (135deg to 405deg)
const ARC_LENGTH = 2 * Math.PI * 90 * (270 / 360); // 424.115

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function CalorieGauge({ eaten, target }: CalorieGaugeProps) {
  const { colors } = useTheme();
  const safeTarget = Math.max(1, target);

  // Start at 0 on initial mount so the gauge visually fills up and counts up
  const [displayEaten, setDisplayEaten] = useState(0);
  const currentRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = currentRef.current;
    const endVal = eaten;
    const duration = 680;
    const startTime = Date.now();

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }

    const step = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = easeOutCubic(t);
      const nextVal = startVal + (endVal - startVal) * eased;
      currentRef.current = nextVal;
      setDisplayEaten(nextVal);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [eaten]);

  const rawRatio = displayEaten / safeTarget;
  const fillRatio = Math.max(0, Math.min(1, rawRatio));
  const dashOffset = ARC_LENGTH * (1 - fillRatio);

  const diff = Math.round(safeTarget - displayEaten);
  const over = diff < 0;
  const primaryNum = Math.abs(diff).toLocaleString();
  const subLabel = over ? 'kcal over' : 'kcal left';

  // Gradual color transition:
  // 0..80% -> brand; 80%..100% -> brand -> warn; 100%+ -> warn -> bad
  let strokeColor = colors.brand;
  if (rawRatio > 0.8 && rawRatio <= 1.0) {
    strokeColor = lerpHex(colors.brand, colors.warn, (rawRatio - 0.8) / 0.2);
  } else if (rawRatio > 1.0) {
    strokeColor = lerpHex(colors.warn, colors.bad, Math.min(1, (rawRatio - 1.0) / 0.15));
  }

  const numberColor =
    rawRatio > 1.0
      ? lerpHex(colors.ink, colors.bad, Math.min(1, (rawRatio - 1.0) / 0.12))
      : colors.ink;

  return (
    <View
      style={styles.wrap}
      accessibilityRole="image"
      accessibilityLabel={`${Math.round(eaten).toLocaleString()} of ${target.toLocaleString()} kcal eaten today, ${Math.abs(target - eaten).toLocaleString()} ${target - eaten < 0 ? 'kcal over' : 'kcal left'}`}
    >
      <Svg width={220} height={196} viewBox="0 0 220 196">
        <Path
          d="M46.36,173.64 A90,90 0 1 1 173.64,173.64"
          fill="none"
          stroke={colors.track}
          strokeWidth={14}
          strokeLinecap="round"
        />
        {fillRatio > 0.002 ? (
          <Path
            d="M46.36,173.64 A90,90 0 1 1 173.64,173.64"
            fill="none"
            stroke={strokeColor}
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={`${ARC_LENGTH.toFixed(2)} ${ARC_LENGTH.toFixed(2)}`}
            strokeDashoffset={dashOffset}
          />
        ) : null}
      </Svg>
      <View style={styles.mid}>
        <Text style={[styles.bigNum, { color: numberColor }]}>{primaryNum}</Text>
        <Text style={[styles.sub, { color: colors.muted }]}>
          {subLabel}
          {'\n'}
          {Math.round(displayEaten).toLocaleString()} of {Math.round(target).toLocaleString()}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 220,
    height: 196,
    alignSelf: 'center',
    position: 'relative',
  },
  mid: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 62,
    alignItems: 'center',
  },
  bigNum: {
    fontFamily: FONTS.displayBold,
    fontSize: 34,
    letterSpacing: -0.6,
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
  },
  sub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginTop: 5,
    textAlign: 'center',
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
});
