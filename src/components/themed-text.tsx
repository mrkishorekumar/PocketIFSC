import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor, Typography, type TypographyRole } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: TypographyRole | 'default' | 'link' | 'code';
  themeColor?: ThemeColor;
};

/** `default` is the old name for the body role; both are kept so call sites read either way. */
const ROLE = { ...Typography, default: Typography.body } as const;

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const role = type === 'link' || type === 'code' ? styles[type] : ROLE[type];

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, role, style]} {...rest} />;
}

const styles = StyleSheet.create({
  link: Typography.body,
  code: {
    fontFamily: Fonts.mono,
    // The monospace face is the platform's, not Inter, so it still takes a weight directly.
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
