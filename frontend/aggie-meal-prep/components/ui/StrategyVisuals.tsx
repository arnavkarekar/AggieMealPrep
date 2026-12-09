import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';
import { StrategyPlan } from '@/store/types';
import { hapticSelect } from '@/utils/haptics';

interface StrategyVisualsProps {
  expenditure: number;
  plan: StrategyPlan;
  showSparkline?: boolean;
  showEquation?: boolean;
  showWeeklyBars?: boolean;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const EXP_POINTS = [2380, 2360, 2395, 2335, 2370, 2325, 2355, 2350];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function useAnimatedNumber(target: number, duration = 560) {
  const [val, setVal] = useState(target);
  const currRef = useRef(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = currRef.current;
    const startTime = Date.now();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    const tick = () => {
      const t = Math.min(1, (Date.now() - startTime) / duration);
      const next = startVal + (target - startVal) * easeOutCubic(t);
      currRef.current = next;
      setVal(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return Math.round(val);
}

export function StrategyVisuals({
  expenditure,
  plan,
  showSparkline = true,
  showEquation = true,
  showWeeklyBars = true,
}: StrategyVisualsProps) {
  const { colors } = useTheme();
  const [selectedDay, setSelectedDay] = useState(2); // Tue

  // Rise animation for sparkline
  const [rise, setRise] = useState(0);
  useEffect(() => {
    const startTime = Date.now();
    let raf: number | null = null;
    const tick = () => {
      const t = Math.min(1, (Date.now() - startTime) / 700);
      setRise(easeOutCubic(t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, []);

  // Staggered bar rise animation
  const barAnims = useMemo(() => DAY_SHORT.map(() => new Animated.Value(0)), []);
  useEffect(() => {
    barAnims.forEach((a) => a.setValue(0));
    Animated.stagger(
      55,
      barAnims.map((a) =>
        Animated.timing(a, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        })
      )
    ).start();
  }, [plan.target, plan.protein, plan.fat, barAnims]);

  const animExp = useAnimatedNumber(expenditure);
  const animDelta = useAnimatedNumber(Math.abs(plan.delta));
  const animTarget = useAnimatedNumber(plan.target);

  // Build expenditure sparkline path rising from baseline y=62
  const base = 62;
  const minE = Math.min(...EXP_POINTS) - 30;
  const maxE = Math.max(...EXP_POINTS) + 30;
  const spanE = Math.max(10, maxE - minE);

  const pts = EXP_POINTS.map((v, i) => {
    const x = 6 + (i / (EXP_POINTS.length - 1)) * 308;
    const targetY = 50 - ((v - minE) / spanE) * 38;
    const y = base - (base - targetY) * rise;
    return { x, y };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`;
  const lastPt = pts[pts.length - 1];

  return (
    <View style={styles.root}>
      {showSparkline ? (
        <View style={styles.sparkWrap}>
          <Svg width="100%" height={68} viewBox="0 0 320 68">
            <Defs>
              <LinearGradient id="expAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={colors.exp} stopOpacity={0.22} />
                <Stop offset="100%" stopColor={colors.exp} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={areaD} fill="url(#expAreaGrad)" />
            <Path
              d={lineD}
              fill="none"
              stroke={colors.exp}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {lastPt ? (
              <Circle
                cx={lastPt.x}
                cy={lastPt.y}
                r={4}
                fill={colors.surface}
                stroke={colors.exp}
                strokeWidth={2.2}
              />
            ) : null}
          </Svg>
        </View>
      ) : null}

      {showEquation ? (
        <View style={styles.eqGrid}>
          <View style={[styles.eqCard, { backgroundColor: colors.raised, borderColor: colors.line }]}>
            <View style={[styles.eqBar, { backgroundColor: colors.exp }]} />
            <Text style={[styles.eqVal, { color: colors.ink }]}>{animExp.toLocaleString()}</Text>
            <Text style={[styles.eqLbl, { color: colors.muted }]}>Expenditure</Text>
          </View>

          <Text style={[styles.eqOp, { color: colors.muted }]}>{plan.op}</Text>

          <View style={[styles.eqCard, { backgroundColor: colors.raised, borderColor: colors.line }]}>
            <View style={[styles.eqBar, { backgroundColor: colors.muted }]} />
            <Text style={[styles.eqVal, { color: colors.ink }]}>{animDelta.toLocaleString()}</Text>
            <Text style={[styles.eqLbl, { color: colors.muted }]}>{plan.opLabel}</Text>
          </View>

          <Text style={[styles.eqOp, { color: colors.muted }]}>=</Text>

          <View
            style={[
              styles.eqCard,
              {
                backgroundColor: colors.brandSoft,
                borderColor: colors.brandText,
              },
            ]}
          >
            <View style={[styles.eqBar, { backgroundColor: colors.brand }]} />
            <Text style={[styles.eqVal, { color: colors.brandText }]}>
              {animTarget.toLocaleString()}
            </Text>
            <Text style={[styles.eqLbl, { color: colors.brandText }]}>Target</Text>
          </View>
        </View>
      ) : null}

      {showWeeklyBars ? (
        <View style={styles.weeklyWrap}>
          <View style={[styles.dayBanner, { backgroundColor: colors.sunken }]}>
            <Text style={[styles.dayBannerTitle, { color: colors.ink }]}>
              {DAY_LABELS[selectedDay]} Target
            </Text>
            <Text style={[styles.dayBannerVal, { color: colors.muted }]}>
              <Text style={{ color: colors.k, fontFamily: FONTS.semiBold }}>
                {plan.target} kcal
              </Text>
              {' · '}
              <Text style={{ color: colors.p, fontFamily: FONTS.semiBold }}>{plan.protein}P</Text>
              {' · '}
              <Text style={{ color: colors.c, fontFamily: FONTS.semiBold }}>{plan.carbs}C</Text>
              {' · '}
              <Text style={{ color: colors.f, fontFamily: FONTS.semiBold }}>{plan.fat}F</Text>
            </Text>
          </View>

          <View style={styles.progGrid}>
            {DAY_SHORT.map((day, idx) => {
              const isSel = selectedDay === idx;
              const barHeightPct = barAnims[idx].interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%'],
              });
              return (
                <Pressable
                  key={`${day}-${idx}`}
                  onPress={() => {
                    hapticSelect();
                    setSelectedDay(idx);
                  }}
                  style={styles.pcolPress}
                >
                  {({ hovered }: { hovered?: boolean }) => (
                    <View
                      style={[
                        styles.pcol,
                        isSel && {
                          backgroundColor: colors.brandSoft,
                          borderColor: colors.brandText,
                          borderWidth: 1,
                        },
                        !isSel && hovered && { backgroundColor: colors.raised },
                      ]}
                    >
                      <View style={styles.barStage}>
                        <Animated.View style={[styles.barStack, { height: barHeightPct }]}>
                          <View style={[styles.kt, { backgroundColor: colors.k }]}>
                            <Text style={[styles.ktText, { color: colors.onK }]}>
                              {plan.target}
                            </Text>
                          </View>
                          <View style={[styles.blk, { flex: plan.pH, backgroundColor: colors.p }]}>
                            <Text style={[styles.blkText, { color: colors.onP }]}>
                              {plan.protein}g
                            </Text>
                          </View>
                          <View style={[styles.blk, { flex: plan.fH, backgroundColor: colors.f }]}>
                            <Text style={[styles.blkText, { color: colors.onF }]}>
                              {plan.fat}g
                            </Text>
                          </View>
                        </Animated.View>
                      </View>
                      <Text
                        style={[
                          styles.dl,
                          {
                            color: isSel ? colors.brandText : colors.muted,
                            fontFamily: isSel ? FONTS.bold : FONTS.medium,
                          },
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, { backgroundColor: colors.k }]} />
              <Text style={[styles.legendText, { color: colors.muted }]}>Calories</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, { backgroundColor: colors.p }]} />
              <Text style={[styles.legendText, { color: colors.muted }]}>
                Protein ({plan.protein}g)
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendBox, { backgroundColor: colors.f }]} />
              <Text style={[styles.legendText, { color: colors.muted }]}>Fat ({plan.fat}g)</Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 14,
  },
  sparkWrap: {
    marginTop: 2,
  },
  eqGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eqCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  eqBar: {
    width: 18,
    height: 3,
    borderRadius: 2,
    marginBottom: 4,
  },
  eqVal: {
    fontFamily: FONTS.displayBold,
    fontSize: 18,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  eqLbl: {
    fontFamily: FONTS.medium,
    fontSize: 11,
  },
  eqOp: {
    fontFamily: FONTS.semiBold,
    fontSize: 18,
  },
  weeklyWrap: {
    gap: 12,
  },
  dayBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    flexWrap: 'wrap',
    gap: 6,
  },
  dayBannerTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  dayBannerVal: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  progGrid: {
    flexDirection: 'row',
    gap: 4,
    height: 210,
  },
  pcolPress: {
    flex: 1,
  },
  pcol: {
    flex: 1,
    borderRadius: 10,
    padding: 3,
    gap: 4,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  barStage: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  barStack: {
    gap: 3,
    overflow: 'hidden',
  },
  kt: {
    height: 22,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ktText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  blk: {
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blkText: {
    fontFamily: FONTS.semiBold,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  dl: {
    textAlign: 'center',
    fontSize: 11.5,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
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
});
