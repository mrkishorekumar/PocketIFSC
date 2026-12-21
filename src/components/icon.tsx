import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import type { SFSymbol } from 'sf-symbols-typescript';
import { type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import { IconSize } from '@/constants/theme';

/**
 * One icon vocabulary for the whole app: SF Symbols on iOS, Material Symbols on Android and
 * web, both drawn by `expo-symbols` from fonts bundled in the app (nothing is fetched). Names
 * describe the job, not the glyph, so a screen never picks a platform icon directly and the
 * two platforms stay in step.
 */
const ICONS = {
  search: { ios: 'magnifyingglass', android: 'search' },
  noResults: { ios: 'magnifyingglass', android: 'search_off' },
  code: { ios: 'number', android: 'numbers' },
  bank: { ios: 'building.columns', android: 'account_balance' },
  branch: { ios: 'mappin.and.ellipse', android: 'location_on' },
  globe: { ios: 'globe', android: 'public' },
  paste: { ios: 'doc.on.clipboard', android: 'content_paste' },
  copy: { ios: 'doc.on.doc', android: 'content_copy' },
  clear: { ios: 'xmark.circle.fill', android: 'cancel' },
  check: { ios: 'checkmark', android: 'check' },
  checkFilled: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  dash: { ios: 'minus', android: 'remove' },
  star: { ios: 'star', android: 'star' },
  starFilled: { ios: 'star.fill', android: 'star' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  call: { ios: 'phone.fill', android: 'call' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  error: { ios: 'exclamationmark.octagon.fill', android: 'error' },
  info: { ios: 'info.circle', android: 'info' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  trash: { ios: 'trash', android: 'delete' },
  filter: { ios: 'line.3.horizontal.decrease', android: 'filter_alt' },
  history: { ios: 'clock.arrow.circlepath', android: 'history' },
  update: { ios: 'arrow.clockwise', android: 'refresh' },
  label: { ios: 'tag', android: 'label' },
  document: { ios: 'doc.text', android: 'description' },
  payments: { ios: 'creditcard', android: 'payments' },
  empty: { ios: 'tray', android: 'inbox' },
} satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>;

export type IconName = keyof typeof ICONS;

/**
 * Icons are decorative here: every control and row they sit in already carries its own
 * `accessibilityLabel`, so announcing the glyph too would read the same thing twice.
 */
export function Icon({
  name,
  size = IconSize.control,
  color,
  style,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  const symbol = ICONS[name];
  return (
    <SymbolView
      name={{ ios: symbol.ios, android: symbol.android, web: symbol.android }}
      size={size}
      tintColor={color}
      weight="semibold"
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
