import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { Icon } from './Icons';

export interface PricePreset {
  label: string;
  value: number;
}

const DEFAULT_PRESETS: PricePreset[] = [
  { label: 'Swipe $0', value: 0 },
  { label: '$3', value: 3 },
  { label: '$5', value: 5 },
  { label: '$8', value: 8 },
  { label: '$12', value: 12 },
];

interface PriceInputProps {
  value: string;
  onChangeText: (next: string) => void;
  label?: string;
  placeholder?: string;
  presets?: PricePreset[];
  showPresets?: boolean;
  onReset?: () => void;
  resetLabel?: string;
  autoFocus?: boolean;
}

function sanitizePriceInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function PriceInput({
  value,
  onChangeText,
  label,
  placeholder = '0.00',
  presets = DEFAULT_PRESETS,
  showPresets = true,
  onReset,
  resetLabel = 'Reset',
  autoFocus = false,
}: PriceInputProps) {
  const { colors } = useTheme();
  const numericVal = parseFloat(value);

  const handleChange = (text: string) => {
    onChangeText(sanitizePriceInput(text));
  };

  return (
    <View style={styles.wrap}>
      {label || onReset ? (
        <View style={styles.headerRow}>
          {label ? (
            <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
          ) : (
            <View />
          )}
          {onReset ? (
            <Pressable
              onPress={onReset}
              hitSlop={8}
              style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
            >
              <Text style={[styles.resetText, { color: colors.brandText }]}>{resetLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: colors.raised,
            borderColor: colors.lineStrong,
          },
        ]}
      >
        <View style={[styles.prefixBadge, { backgroundColor: colors.sunken }]}>
          <Text style={[styles.prefixSymbol, { color: colors.ink }]}>$</Text>
        </View>
        <TextInput
          value={value}
          onChangeText={handleChange}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          autoFocus={autoFocus}
          style={[styles.input, { color: colors.ink }]}
        />
        {value.length > 0 ? (
          <Pressable
            onPress={() => onChangeText('')}
            hitSlop={8}
            style={[styles.clearBtn, { backgroundColor: colors.sunken }]}
          >
            <Icon name="close" size={13} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {showPresets ? (
        <View style={styles.presetsRow}>
          {presets.map((p) => {
            const active =
              value.trim() !== '' &&
              Number.isFinite(numericVal) &&
              Math.abs(numericVal - p.value) < 0.005;
            return (
              <Pressable
                key={p.label}
                onPress={() => onChangeText(p.value.toFixed(2))}
                style={({ pressed }) => [
                  styles.presetChip,
                  {
                    backgroundColor: active ? colors.brand : colors.surface,
                    borderColor: active ? colors.brand : colors.lineStrong,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.presetText,
                    {
                      color: active ? colors.brandInk : colors.ink,
                      fontFamily: active ? FONTS.semiBold : FONTS.medium,
                    },
                  ]}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  resetText: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
  },
  inputBox: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingLeft: 8,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  prefixBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefixSymbol: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  input: {
    flex: 1,
    fontFamily: FONTS.semiBold,
    fontSize: 16,
    paddingVertical: 10,
    fontVariant: ['tabular-nums'],
  },
  clearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    minHeight: 30,
    paddingHorizontal: 11,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
