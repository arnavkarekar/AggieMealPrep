export type ThemeMode = 'light' | 'dark';
export type AppearancePreference = 'system' | 'light' | 'dark';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  raised: string;
  sunken: string;
  track: string;
  line: string;
  lineStrong: string;
  ink: string;
  muted: string;
  brand: string;
  brandInk: string;
  brandText: string;
  brandSoft: string;
  accent: string;
  btn: string;
  btnInk: string;
  btnNeutral: string;
  k: string;
  p: string;
  f: string;
  c: string;
  exp: string;
  onK: string;
  onP: string;
  onF: string;
  onC: string;
  good: string;
  warn: string;
  bad: string;
  badSoft: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#F4F4F4',
  surface: '#FFFFFF',
  raised: '#F8F8F8',
  sunken: '#EDEDED',
  track: '#E7E7E7',
  line: 'rgba(17, 17, 17, 0.08)',
  lineStrong: 'rgba(17, 17, 17, 0.16)',
  ink: '#111111',
  muted: '#666666',
  brand: '#500000',
  brandInk: '#FFFFFF',
  brandText: '#500000',
  brandSoft: 'rgba(80, 0, 0, 0.08)',
  accent: '#500000',
  btn: '#500000',
  btnInk: '#FFFFFF',
  btnNeutral: '#111111',
  k: '#2E6BE6',
  p: '#CC2E7A',
  f: '#B37A00',
  c: '#008562',
  exp: '#D0521C',
  onK: '#FFFFFF',
  onP: '#FFFFFF',
  onF: '#111111',
  onC: '#FFFFFF',
  good: '#1F8A4C',
  warn: '#9A6500',
  bad: '#C0352B',
  badSoft: 'rgba(192, 53, 43, 0.10)',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#0E0E0E',
  surface: '#1A1A1A',
  raised: '#222222',
  sunken: '#141414',
  track: '#2D2D2D',
  line: 'rgba(255, 255, 255, 0.07)',
  lineStrong: 'rgba(255, 255, 255, 0.15)',
  ink: '#F2F2F2',
  muted: '#9A9A9A',
  brand: '#A3243A',
  brandInk: '#FFFFFF',
  brandText: '#F08A98',
  brandSoft: 'rgba(240, 138, 152, 0.11)',
  accent: '#F08A98',
  btn: '#A3243A',
  btnInk: '#FFFFFF',
  btnNeutral: '#F2F2F2',
  k: '#5B9CF5',
  p: '#EB6AA0',
  f: '#C4921C',
  c: '#2FAE78',
  exp: '#F08A4B',
  onK: '#111111',
  onP: '#111111',
  onF: '#111111',
  onC: '#111111',
  good: '#4CC38A',
  warn: '#E0B341',
  bad: '#FF7A70',
  badSoft: 'rgba(255, 122, 112, 0.12)',
};

export const FONTS = {
  // Body & UI — DM Sans (Premium Sans pair)
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semiBold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  // Headings & Display — Plus Jakarta Sans (Premium Sans pair)
  displayMedium: 'PlusJakartaSans_500Medium',
  display: 'PlusJakartaSans_600SemiBold',
  displayBold: 'PlusJakartaSans_700Bold',
} as const;

export const RADII = {
  sm: 10,
  md: 14,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;
