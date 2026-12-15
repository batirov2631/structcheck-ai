/**
 * Нижнее меню в стиле iOS: группы строк (заголовок группы, строка с мелкой подписью) и «Отмена» снизу.
 * Работает и в Expo Go, и в веб-версии (Modal из React Native). На широком экране — по центру, до 560 px.
 */

import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';

export interface SheetItem {
  key: string;
  title: string;
  caption?: string;
  disabled?: boolean;
  onPress: () => void;
}

export interface SheetGroup {
  title: string;
  items: readonly SheetItem[];
}

export function ActionSheet({
  visible,
  groups,
  onClose,
}: {
  visible: boolean;
  groups: readonly SheetGroup[];
  onClose: () => void;
}) {
  const theme = useTheme();
  // Сначала закрываем меню, потом выполняем действие (иначе на iPhone не откроется следующее окно).
  const choose = (item: SheetItem) => {
    haptic.tick();
    onClose();
    setTimeout(item.onPress, 350);
  };
  const card = { backgroundColor: theme.backgroundElement };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Закрыть меню" style={styles.backdrop} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={styles.wrap} pointerEvents="box-none">
        <View style={styles.sheet}>
          <View style={[styles.card, card]}>
            {groups.map((g, gi) => (
              <View key={g.title}>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={[styles.groupTitle, gi > 0 && { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: theme.separator }]}>
                  {g.title}
                </ThemedText>
                {g.items.map((it) => (
                  <Pressable
                    key={it.key}
                    accessibilityRole="button"
                    accessibilityLabel={it.caption ? `${it.title}: ${it.caption}` : it.title}
                    disabled={it.disabled}
                    onPress={() => choose(it)}
                    style={({ pressed }) => [
                      styles.row,
                      { borderTopColor: theme.separator },
                      pressed && { backgroundColor: theme.backgroundSelected },
                      it.disabled && { opacity: 0.4 },
                    ]}>
                    <ThemedText style={[styles.rowTitle, { color: theme.tint }]}>{it.title}</ThemedText>
                    {it.caption ? (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                        {it.caption}
                      </ThemedText>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={({ pressed }) => [styles.card, styles.cancel, card, pressed && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText style={[styles.rowTitle, styles.cancelText, { color: theme.tint }]}>Отмена</ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 560, paddingHorizontal: Spacing.two, paddingBottom: Spacing.two, gap: Spacing.two },
  card: { borderRadius: 14, overflow: 'hidden' },
  groupTitle: { textAlign: 'center', paddingTop: 12, paddingBottom: 6, fontSize: 13 },
  row: { minHeight: 56, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  rowTitle: { fontSize: 18, lineHeight: 23, textAlign: 'center' },
  center: { textAlign: 'center' },
  cancel: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontWeight: '600' },
});
