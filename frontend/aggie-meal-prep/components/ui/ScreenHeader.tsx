import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';

interface ScreenHeaderProps {
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
}

export function ScreenHeader({ eyebrow, title, right }: ScreenHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.accentBar, { backgroundColor: colors.brand }]} />
      <View style={styles.row}>
        <View style={styles.titleBlock}>
          <Text style={[styles.eyebrow, { color: colors.brandText }]}>{eyebrow}</Text>
          <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  accentBar: {
    width: 28,
    height: 3,
    borderRadius: 2,
    marginBottom: 9,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 10,
  },
  titleBlock: {
    flex: 1,
  },
  eyebrow: {
    fontFamily: FONTS.semiBold,
    fontSize: 12,
    letterSpacing: 0.72,
    textTransform: 'uppercase',
  },
  title: {
    fontFamily: FONTS.displayBold,
    fontSize: 30,
    letterSpacing: -0.5,
    lineHeight: 36,
    marginTop: 2,
  },
  right: {
    marginBottom: 2,
  },
});
