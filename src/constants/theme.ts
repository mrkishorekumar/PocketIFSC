import { Platform } from 'react-native';

// Contrast note: light `tint` and `danger` are chosen so that text in those colours clears
// WCAG AA (4.5:1) on every surface they appear on, including `backgroundSelected` (the
// darkest light-mode surface). `onTint` is the label colour for a filled `tint` button;
// white on the dark-mode tint would only reach 2.5:1.
export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    tint: '#1259D6',
    onTint: '#ffffff',
    danger: '#B71C1C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    tint: '#58A6FF',
    onTint: '#0B1117',
    danger: '#FF6B6B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', mono: 'ui-monospace' },
  default: { sans: 'normal', mono: 'monospace' },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Corner radii. Pills for chips, `element` for inputs and rows, `card` for cards. */
export const Radius = {
  element: 12,
  card: 16,
  pill: 999,
} as const;

/** Smallest comfortable touch target (iOS HIG 44pt, Material 48dp). */
export const MinTouchTarget = 44;

export const MaxContentWidth = 800;
