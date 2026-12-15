/**
 * Сгруппированные списки в стиле iOS (как «Настройки»): белая карточка со скруглением 12,
 * ячейки разделены тонкой линией с отступом слева; заголовок группы — серым над карточкой,
 * пояснение — серым под ней. Значки линейные, одного цвета, без цветных квадратов.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type IconName = keyof typeof Ionicons.glyphMap;

interface ListSectionProps {
  header?: string;
  /** Справа от заголовка группы — ссылка или кнопка («+», «Все»). */
  headerAction?: ReactNode;
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ListSection({ header, headerAction, footer, children, style }: ListSectionProps) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.section, style]}>
      {(header || headerAction) && (
        <View style={styles.headerRow}>
          <ThemedText style={[styles.header, { color: theme.textSecondary }]} accessibilityRole="header">
            {header}
          </ThemedText>
          {headerAction}
        </View>
      )}
      {rows.length > 0 && (
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          {rows.map((row, i) => (
            <View key={row.key ?? i}>
              {i > 0 && <View style={[styles.separator, { backgroundColor: theme.separator }]} />}
              {row}
            </View>
          ))}
        </View>
      )}
      {footer ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
          {footer}
        </ThemedText>
      ) : null}
    </View>
  );
}

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** Справа серым — значение («ТГВ · 2 курс»). */
  value?: string;
  /** Справа — свой элемент (переключатель, значок). */
  right?: ReactNode;
  /** Слева — свой элемент вместо значка. */
  left?: ReactNode;
  onPress?: () => void;
  /** Стрелка «›» справа (по умолчанию — если ячейку можно нажать). */
  chevron?: boolean;
  /** Ссылка-действие: текст синий («Добавить пару»). */
  action?: boolean;
  destructive?: boolean;
  accessibilityLabel?: string;
}

export function ListRow({
  title,
  subtitle,
  icon,
  value,
  right,
  left,
  onPress,
  chevron,
  action = false,
  destructive = false,
  accessibilityLabel,
}: ListRowProps) {
  const theme = useTheme();
  const showChevron = chevron ?? (onPress !== undefined && !action);
  const titleColor = destructive ? theme.danger : action ? theme.tint : theme.text;
  const iconColor = destructive ? theme.danger : action ? theme.tint : theme.icon;

  const body = (
    <>
      {left ?? (icon ? <Ionicons name={icon} size={22} color={iconColor} style={styles.icon} /> : null)}
      <View style={styles.texts}>
        <ThemedText style={[styles.title, { color: titleColor }]}>{title}</ThemedText>
        {subtitle ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <ThemedText themeColor="textSecondary" style={styles.value} numberOfLines={1}>
          {value}
        </ThemedText>
      ) : null}
      {right}
      {showChevron && <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} style={styles.chevron} />}
    </>
  );

  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundSelected }]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 7 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 22 },
  header: { fontSize: 13, lineHeight: 18, textTransform: 'uppercase', letterSpacing: 0.2 },
  card: { borderRadius: Radius.md, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  footer: { paddingHorizontal: 16, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 16, paddingVertical: 11, gap: 12 },
  icon: { width: 26, textAlign: 'center' },
  texts: { flex: 1, gap: 1 },
  title: { fontSize: 17, lineHeight: 22 },
  subtitle: { fontSize: 13, lineHeight: 18 },
  value: { fontSize: 17, lineHeight: 22, maxWidth: '45%' },
  chevron: { marginRight: -4 },
});
