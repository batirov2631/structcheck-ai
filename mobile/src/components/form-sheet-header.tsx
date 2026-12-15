/**
 * Шапка формы в окне снизу («Новый дедлайн», «Новая пара»), как в «Напоминаниях» iPhone:
 * слева «Отмена», по центру заголовок, справа «Сохранить».
 *
 * Шапка рисуется самим экраном, а не навигацией: так она с первого кадра такая, какой
 * останется, — без подмены заголовка и кнопок после открытия (это и было «миганием»).
 * Высота и ширина кнопок постоянные, заголовок по центру — ничего не сдвигается.
 */

import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';

/** Высота шапки без отступа сверху. */
export const FORM_HEADER_HEIGHT = 56;

interface FormSheetHeaderProps {
  title: string;
  onCancel: () => void;
  /** Без onSave справа пусто (например, «уже удалено»). */
  onSave?: () => void;
  cancelLabel?: string;
  saveLabel?: string;
}

export function FormSheetHeader({
  title,
  onCancel,
  onSave,
  cancelLabel = 'Отмена',
  saveLabel = 'Сохранить',
}: FormSheetHeaderProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // На iPhone окно снизу начинается ниже статус-бара — отступ не нужен.
  // В вебе и на Android окно может быть во весь экран — отступаем от выреза.
  const top = Platform.OS === 'ios' ? 0 : insets.top;

  return (
    <View
      style={[
        styles.bar,
        { paddingTop: top, height: FORM_HEADER_HEIGHT + top, borderBottomColor: theme.border },
      ]}>
      <View style={[styles.titleWrap, { top }]} pointerEvents="none">
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onCancel}
        hitSlop={10}
        style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
        <Text style={[styles.cancel, { color: theme.tint }]}>{cancelLabel}</Text>
      </Pressable>
      {onSave ? (
        <Pressable
          accessibilityRole="button"
          onPress={onSave}
          hitSlop={10}
          style={({ pressed }) => [styles.side, styles.sideRight, pressed && styles.pressed]}>
          <Text style={[styles.save, { color: theme.tint }]}>{saveLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.side} />
      )}
    </View>
  );
}

const SIDE_WIDTH = 104;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleWrap: {
    position: 'absolute',
    left: SIDE_WIDTH + 16,
    right: SIDE_WIDTH + 16,
    height: FORM_HEADER_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '600' },
  side: { width: SIDE_WIDTH, height: 44, justifyContent: 'center' },
  sideRight: { alignItems: 'flex-end' },
  cancel: { fontSize: 17 },
  save: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.5 },
});
