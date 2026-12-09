import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeContext';
import { FONTS } from '@/theme/tokens';

export type IconName =
  | 'dashboard'
  | 'foodLog'
  | 'plus'
  | 'minus'
  | 'strategy'
  | 'more'
  | 'search'
  | 'close'
  | 'chevronRight'
  | 'chevronLeft'
  | 'arrowDown'
  | 'arrowUp'
  | 'theme'
  | 'sun'
  | 'bell'
  | 'mail'
  | 'lock'
  | 'target'
  | 'list'
  | 'units'
  | 'exportData'
  | 'trash'
  | 'dollar'
  | 'edit'
  | 'check'
  | 'user'
  | 'eye'
  | 'eyeOff';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 20, color, strokeWidth = 1.8 }: IconProps) {
  const { colors } = useTheme();
  const stroke = color ?? colors.ink;

  const common = {
    fill: 'none' as const,
    stroke,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'dashboard' && (
        <Path d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z" {...common} />
      )}
      {name === 'foodLog' && (
        <Path
          d="M6 3h10a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2z M9 8h6 M9 12h6 M9 16h3"
          {...common}
        />
      )}
      {name === 'plus' && <Path d="M12 5v14 M5 12h14" {...common} />}
      {name === 'minus' && <Path d="M5 12h14" {...common} />}
      {name === 'strategy' && (
        <>
          <Circle cx="12" cy="6" r="2.5" {...common} />
          <Circle cx="6" cy="17" r="2.5" {...common} />
          <Circle cx="18" cy="17" r="2.5" {...common} />
          <Path d="M11 8.2l-3.8 6.6 M13 8.2l3.8 6.6 M8.5 17h7" {...common} />
        </>
      )}
      {name === 'more' && (
        <>
          <Circle cx="12" cy="12" r="9" {...common} />
          <Path d="M8 12h.01 M12 12h.01 M16 12h.01" {...common} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="6.5" {...common} />
          <Path d="M20 20l-4.2-4.2" {...common} />
        </>
      )}
      {name === 'close' && <Path d="M6 6l12 12 M18 6L6 18" {...common} />}
      {name === 'chevronRight' && <Path d="M9 6l6 6-6 6" {...common} />}
      {name === 'chevronLeft' && <Path d="M15 6l-6 6 6 6" {...common} />}
      {name === 'arrowDown' && <Path d="M12 5v14 M6 13l6 6 6-6" {...common} />}
      {name === 'arrowUp' && <Path d="M12 19V5 M6 11l6-6 6 6" {...common} />}
      {name === 'theme' && (
        <>
          <Circle cx="12" cy="12" r="8" {...common} />
          <Path d="M12 4a8 8 0 0 1 0 16z" fill={stroke} stroke={stroke} strokeWidth={1} />
        </>
      )}
      {name === 'sun' && (
        <>
          <Circle cx="12" cy="12" r="4" {...common} />
          <Path
            d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4"
            {...common}
          />
        </>
      )}
      {name === 'bell' && (
        <Path
          d="M12 3a6 6 0 0 0-6 6c0 5-2 6-2 6h16s-2-1-2-6a6 6 0 0 0-6-6z M10 20a2 2 0 0 0 4 0"
          {...common}
        />
      )}
      {name === 'mail' && (
        <>
          <Rect x="3" y="5" width="18" height="14" rx="2" {...common} />
          <Path d="M3 7l9 6 9-6" {...common} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x="5" y="11" width="14" height="9" rx="2" {...common} />
          <Path d="M8 11V7a4 4 0 0 1 8 0v4" {...common} />
        </>
      )}
      {name === 'target' && (
        <>
          <Path d="M12 3v4 M12 17v4 M3 12h4 M17 12h4" {...common} />
          <Circle cx="12" cy="12" r="5" {...common} />
        </>
      )}
      {name === 'list' && <Path d="M4 7h16 M4 12h16 M4 17h10" {...common} />}
      {name === 'units' && <Path d="M4 6h16 M4 12h16 M4 18h16" {...common} />}
      {name === 'exportData' && (
        <Path
          d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0z"
          {...common}
        />
      )}
      {name === 'trash' && (
        <Path
          d="M4 7h16 M10 11v6 M14 11v6 M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12 M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
          {...common}
        />
      )}
      {name === 'dollar' && (
        <Path
          d="M12 3v18 M16.5 7.5a3.5 3.5 0 0 0-3.5-2.5h-2.5a3 3 0 0 0 0 6h3a3 3 0 0 1 0 6H10a3.5 3.5 0 0 1-3.5-2.5"
          {...common}
        />
      )}
      {name === 'edit' && (
        <Path
          d="M12 20h9 M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"
          {...common}
        />
      )}
      {name === 'check' && <Path d="M5 13l4 4L19 7" {...common} />}
      {name === 'user' && (
        <>
          <Circle cx="12" cy="8" r="3.6" {...common} />
          <Path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" {...common} />
        </>
      )}
      {name === 'eye' && (
        <>
          <Path d="M2.5 12S6 5.75 12 5.75 21.5 12 21.5 12S18 18.25 12 18.25 2.5 12 2.5 12z" {...common} />
          <Circle cx="12" cy="12" r="3" {...common} />
        </>
      )}
      {name === 'eyeOff' && (
        <>
          <Path
            d="M10.6 6a7.9 7.9 0 0 1 1.4-.12c6 0 9.5 6.12 9.5 6.12a17 17 0 0 1-2.5 3.32M6.4 7.9A17.4 17.4 0 0 0 2.5 12S6 18.25 12 18.25a8.3 8.3 0 0 0 3.5-.77"
            {...common}
          />
          <Path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" {...common} />
          <Path d="M3.5 3.5l17 17" {...common} />
        </>
      )}
    </Svg>
  );
}

export function BrandMark({ size = 28 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Rect x="1" y="1" width="26" height="26" rx="8" fill={colors.brand} />
      <Circle
        cx="14"
        cy="14"
        r="7"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeDasharray="33 11"
        rotation="-90"
        origin="14, 14"
      />
    </Svg>
  );
}

export function BrandLockup() {
  const { colors } = useTheme();
  return (
    <View style={styles.lockup}>
      <BrandMark size={28} />
      <Text style={[styles.brandName, { color: colors.ink }]}>AggieMealPrep</Text>
      <View style={[styles.tamuBadge, { backgroundColor: colors.brand }]}>
        <Text style={[styles.tamuText, { color: colors.brandInk }]}>TAMU</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    letterSpacing: -0.32,
  },
  tamuBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  tamuText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
});
