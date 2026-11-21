import { View, type ViewProps } from 'react-native';

import { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  /**
   * Цвет фона из темы. Без type — прозрачный: под экранами лежит градиентный фон
   * (components/app-background.tsx), и его должно быть видно.
   */
  type?: ThemeColor;
};

export function ThemedView({ style, lightColor, darkColor, type, ...otherProps }: ThemedViewProps) {
  const theme = useTheme();

  return <View style={[type ? { backgroundColor: theme[type] } : null, style]} {...otherProps} />;
}
