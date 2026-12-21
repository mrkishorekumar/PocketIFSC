import { Platform, type TextStyle } from 'react-native';

// Contrast note: light `tint` and `danger` are chosen so that text in those colours clears
// WCAG AA (4.5:1) on every surface they appear on, including `backgroundSelected` (the
// darkest light-mode surface) and the `*Surface` callout fills below. `onTint` is the label
// colour for a filled `tint` button; white on the dark-mode tint would only reach 2.5:1.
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
    // Hairline that separates a card or row from the page without adding a second fill.
    border: '#DFE1E7',
    // Callout fills. `danger` on dangerSurface is 5.8:1, `tint` on accentSurface 5.4:1.
    dangerSurface: '#FDEDED',
    accentSurface: '#EAF1FD',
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
    border: '#35383D',
    // `danger` on dangerSurface is 6.2:1, `tint` on accentSurface 6.2:1.
    dangerSurface: '#2A1618',
    accentSurface: '#10243A',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Inter, bundled as four static weights in `assets/fonts` and loaded in the root layout.
 * Each weight is its own family because Android does not synthesise weights for a custom
 * font: asking for `fontWeight: 700` on `Inter_400Regular` renders regular there and bold
 * on iOS. Styles therefore name the family and never set `fontWeight`.
 */
export const FontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** Every Inter file the app ships, keyed by the family name used in styles. */
export const InterFonts = {
  [FontFamily.regular]: require('@/assets/fonts/Inter_400Regular.ttf') as number,
  [FontFamily.medium]: require('@/assets/fonts/Inter_500Medium.ttf') as number,
  [FontFamily.semiBold]: require('@/assets/fonts/Inter_600SemiBold.ttf') as number,
  [FontFamily.bold]: require('@/assets/fonts/Inter_700Bold.ttf') as number,
};

/**
 * Codes stay in the platform monospace face: IFSC, MICR and SWIFT are read character by
 * character and compared against a cheque or a message, so a fixed advance matters more
 * than matching Inter. Inter covers everything else.
 */
export const Fonts = Platform.select({
  ios: { sans: FontFamily.regular, mono: 'ui-monospace' },
  default: { sans: FontFamily.regular, mono: 'monospace' },
});

/**
 * Text roles. Each one is a job on screen, not a size: `body` reads, `label` names a value,
 * `meta` is supporting detail, `heading` opens a section. Sizes are unscaled points, so
 * platform text scaling still applies on top of them.
 */
export const Typography = {
  /** Screen-level title. Reserved for a large header; screens normally use the navigator's. */
  title: { fontFamily: FontFamily.bold, fontSize: 34, lineHeight: 41, letterSpacing: -0.5 },
  subtitle: { fontFamily: FontFamily.semiBold, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  /** The name of the thing a card is about (bank, branch): the loudest text in a card. */
  cardTitle: { fontFamily: FontFamily.semiBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  /** Opens a section inside a screen. */
  heading: { fontFamily: FontFamily.semiBold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: FontFamily.regular, fontSize: 16, lineHeight: 24 },
  /** Body weight for a row title or a value that has to win over its neighbours. */
  bodyStrong: { fontFamily: FontFamily.semiBold, fontSize: 16, lineHeight: 24, letterSpacing: -0.1 },
  /** Control labels: one step down from body so a button never outshouts the content. */
  button: { fontFamily: FontFamily.semiBold, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  small: { fontFamily: FontFamily.regular, fontSize: 14, lineHeight: 20 },
  smallBold: { fontFamily: FontFamily.semiBold, fontSize: 14, lineHeight: 20, letterSpacing: -0.1 },
  /** Names a value (“MICR”, “State”). Smaller and tracked out so it reads as a label. */
  label: { fontFamily: FontFamily.medium, fontSize: 13, lineHeight: 18, letterSpacing: 0.2 },
} as const satisfies Record<string, TextStyle>;

export type TypographyRole = keyof typeof Typography;

/** Counts and amounts line up column-wise when digits share one advance. */
export const TabularNumbers: TextStyle = { fontVariant: ['tabular-nums'] };

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  /** The middle step an 8-only scale misses: label-to-value, icon-to-text. */
  twoHalf: 12,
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

/** Icon sizes. `inline` sits beside text, `control` in a button, `state` leads an empty state. */
export const IconSize = {
  inline: 16,
  control: 18,
  row: 20,
  state: 32,
} as const;

/**
 * A card lifts off the page by a hairline border plus a soft, offset shadow. In dark mode the
 * shadow is invisible against black, so the border carries the separation on its own.
 */
export const CardShadow = Platform.select({
  ios: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  android: { elevation: 1 },
  default: {},
});
