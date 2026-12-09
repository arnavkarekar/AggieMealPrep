import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS, RADII } from '@/theme/tokens';
import { DIETARY_NOTES, NONE_OPTION, isCustomTag, normalizeCustomTag } from '@/store/dietary';
import { Icon } from '@/components/ui/Icons';
import { hapticSelect, hapticTap } from '@/utils/haptics';

interface Props {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  /** Background for unselected chips — screens differ (surface vs raised). */
  chipBackground: string;
  /** Adds a "None" chip that clears the whole selection. */
  includeNone?: boolean;
  /** Placeholder for the free-text field, e.g. "Shellfish, cilantro…". */
  customPlaceholder?: string;
  /** Shows the gloss line for selected options that have one. */
  showNotes?: boolean;
}

/**
 * Chip grid for dietary preferences or allergens, with a free-text escape
 * hatch. Presets and custom entries are stored in the same string array; only
 * custom ones render a remove button, since a preset is removed by tapping it
 * again.
 */
export function TagPicker({
  options,
  selected,
  onChange,
  chipBackground,
  includeNone = false,
  customPlaceholder = 'Add your own…',
  showNotes = false,
}: Props) {
  const { colors } = useTheme();
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const custom = selected.filter((t) => isCustomTag(t, options));

  const toggle = (tag: string) => {
    hapticSelect();
    if (tag === NONE_OPTION) {
      onChange([]);
      return;
    }
    onChange(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);
  };

  const commitDraft = () => {
    const tag = normalizeCustomTag(draft, selected, options);
    if (!tag) {
      setDraft('');
      setAdding(false);
      return;
    }
    if (!selected.includes(tag)) {
      hapticSelect();
      onChange([...selected, tag]);
    }
    setDraft('');
    // Keep the field open so several can be added in a row.
    inputRef.current?.focus();
  };

  const renderChip = (tag: string, on: boolean, removable = false) => (
    <Pressable
      key={tag}
      onPress={() => toggle(tag)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={tag}
      style={[
        styles.chip,
        {
          backgroundColor: on ? colors.brand : chipBackground,
          borderColor: on ? colors.brand : colors.lineStrong,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: on ? colors.brandInk : colors.ink }]}>{tag}</Text>
      {removable ? (
        <Icon name="close" size={13} color={on ? colors.brandInk : colors.muted} />
      ) : null}
    </Pressable>
  );

  const notes = showNotes
    ? selected.filter((t) => DIETARY_NOTES[t]).map((t) => `${t} — ${DIETARY_NOTES[t]}`)
    : [];

  return (
    <View>
      <View style={styles.chips}>
        {includeNone
          ? renderChip(NONE_OPTION, selected.length === 0)
          : null}
        {options.map((tag) => renderChip(tag, selected.includes(tag)))}
        {custom.map((tag) => renderChip(tag, true, true))}

        <Pressable
          onPress={() => {
            hapticTap();
            setAdding((v) => !v);
          }}
          accessibilityRole="button"
          accessibilityLabel={adding ? 'Close custom entry' : 'Add a custom option'}
          style={[
            styles.chip,
            styles.addChip,
            { borderColor: colors.brand, backgroundColor: 'transparent' },
          ]}
        >
          <Icon name={adding ? 'close' : 'plus'} size={13} color={colors.brandText} />
          <Text style={[styles.chipText, { color: colors.brandText }]}>
            {adding ? 'Close' : 'Add your own'}
          </Text>
        </Pressable>
      </View>

      {adding ? (
        <View style={styles.addRow}>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={setDraft}
            placeholder={customPlaceholder}
            placeholderTextColor={colors.muted}
            autoFocus
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={32}
            returnKeyType="done"
            onSubmitEditing={commitDraft}
            style={[
              styles.addInput,
              {
                backgroundColor: chipBackground,
                borderColor: colors.lineStrong,
                color: colors.ink,
              },
            ]}
          />
          <Pressable
            onPress={commitDraft}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Add"
            style={[
              styles.addBtn,
              {
                backgroundColor: colors.brand,
                opacity: draft.trim() ? 1 : 0.45,
              },
            ]}
          >
            <Text style={[styles.addBtnText, { color: colors.brandInk }]}>Add</Text>
          </Pressable>
        </View>
      ) : null}

      {notes.length ? (
        <View style={styles.notes}>
          {notes.map((n) => (
            <Text key={n} style={[styles.noteText, { color: colors.muted }]}>
              {n}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  addChip: {
    borderStyle: 'dashed',
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  addInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
    borderWidth: 1,
    fontFamily: FONTS.regular,
    fontSize: 14,
  },
  addBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  notes: {
    marginTop: 10,
    gap: 3,
  },
  noteText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 17,
  },
});
