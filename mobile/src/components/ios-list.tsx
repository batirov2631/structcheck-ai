/**
 * Сгруппированные списки в стиле iOS (как «Настройки»): белая карточка со скруглением 12,
 * ячейки разделены тонкой линией с отступом слева; заголовок группы — серым над карточкой,
 * пояснение — серым под ней. Значок слева — белый в цветном скруглённом квадратике, как в «Настройках»
 * iPhone: цвет задаёт строка (color) или вся группа (tint).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, createContext, isValidElement, useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { PressableScale } from '@/components/motion';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Размер квадратика со значком в строке. */
const TILE = 29;
/** Отступ разделителя у строки с квадратиком: линия начинается под текстом, как в iOS. */
const TILE_INSET = 16 + TILE + 12;

/** Цвет квадратиков по умолчанию для строк группы. */
const TintContext = createContext<string | undefined>(undefined);

/** Залитый вариант значка («book-outline» → «book»): на цветном квадратике он читается лучше. */
function filled(icon: IconName): IconName {
  const base = icon.replace(/-outline$/, '');
  return base in Ionicons.glyphMap ? (base as IconName) : icon;
}

/** Белый значок в цветном скруглённом квадратике. */
export function IconTile({ icon, color, size = TILE }: { icon: IconName; color: string; size?: number }) {
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.24), backgroundColor: color }]}>
      <Ionicons name={filled(icon)} size={Math.round(size * 0.62)} color="#FFFFFF" />
    </View>
  );
}

interface ListSectionProps {
  header?: string;
  /** Справа от заголовка группы — ссылка или кнопка («+», «Все»). */
  headerAction?: ReactNode;
  /** Короткая серая подпись под заголовком: что в этой группе. */
  description?: string;
  footer?: string;
  /** Цвет квадратиков со значками у всех строк группы (строка может задать свой — color). */
  tint?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ListSection({ header, headerAction, description, footer, tint, children, style }: ListSectionProps) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  // У строки с квадратиком разделитель над ней начинается под текстом.
  const tiled = (row: (typeof rows)[number]) => {
    const p = row.props as Partial<ListRowProps>;
    return p.icon !== undefined && !p.action && (p.color ?? tint) !== undefined;
  };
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
      {description ? (
        <ThemedText themeColor="textSecondary" style={styles.description}>
          {description}
        </ThemedText>
      ) : null}
      {rows.length > 0 && (
        <TintContext.Provider value={tint}>
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            {rows.map((row, i) => (
              <View key={row.key ?? i}>
                {i > 0 && (
                  <View
                    style={[
                      styles.separator,
                      { backgroundColor: theme.separator, marginLeft: tiled(row) && tiled(rows[i - 1]) ? TILE_INSET : 16 },
                    ]}
                  />
                )}
                {row}
              </View>
            ))}
          </View>
        </TintContext.Provider>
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
  /** Цвет квадратика под значком (по умолчанию — tint группы; без цвета значок линейный). */
  color?: string;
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
  color,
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
  const groupTint = useContext(TintContext);
  const tileColor = action ? undefined : (color ?? groupTint);
  const showChevron = chevron ?? (onPress !== undefined && !action);
  const titleColor = destructive ? theme.danger : action ? theme.tint : theme.text;
  const iconColor = destructive ? theme.danger : action ? theme.tint : theme.icon;

  const body = (
    <>
      {left ??
        (icon ? (
          tileColor ? (
            <IconTile icon={icon} color={destructive ? theme.danger : tileColor} />
          ) : (
            <Ionicons name={icon} size={22} color={iconColor} style={styles.icon} />
          )
        ) : null)}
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
  return <PressableRow onPress={onPress} label={accessibilityLabel ?? title} pressedColor={theme.backgroundSelected}>{body}</PressableRow>;
}

/** Строка с нажатием: подсветка, как в iOS, и лёгкая «пружина» (0.98). */
function PressableRow({ onPress, label, pressedColor, children }: { onPress: () => void; label: string; pressedColor: string; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      scaleTo={0.98}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[styles.row, pressed && { backgroundColor: pressedColor }]}>
      {children}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  section: { gap: 7 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 22 },
  header: { fontSize: 13, lineHeight: 18, textTransform: 'uppercase', letterSpacing: 0.2 },
  description: { paddingHorizontal: 16, fontSize: 13, lineHeight: 18, marginTop: -4 },
  tile: { alignItems: 'center', justifyContent: 'center' },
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
