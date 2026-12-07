/**
 * Карточка «С чего начать» на экране «Сегодня» (по итогам теста на 5 пользователях:
 * «много вкладок, непонятно, с чего начать»). Три крупных действия; крестик прячет карточку навсегда
 * (настройка startCardHidden, хранится на телефоне).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/settings/settings-context';

type IconName = keyof typeof Ionicons.glyphMap;

export function StartCard() {
  const theme = useTheme();
  const { settings, updateSettings } = useSettings();
  if (settings.startCardHidden) return null;

  const actions: { title: string; text: string; icon: IconName; color: string; soft: string; href: Href }[] = [
    { title: 'Проверить балку по нормам', text: 'Ввести размеры и нагрузку — расчёт по СП РК EN 1993-1-1', icon: 'calculator-outline', color: theme.calcText, soft: theme.calcSoft, href: '/steel-beam' },
    { title: 'Спросить ИИ по нормам', text: 'Ответ со ссылкой на документ и пункт', icon: 'chatbubbles-outline', color: theme.chatText, soft: theme.chatSoft, href: '/chat' },
    { title: 'Найти норму', text: 'Поиск по СП РК, ГОСТ и другим документам', icon: 'search-outline', color: theme.normsText, soft: theme.normsSoft, href: '/norms' },
  ];

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
      <View style={styles.head}>
        <ThemedText type="smallBold" style={styles.title}>
          С чего начать
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Скрыть карточку «С чего начать»"
          hitSlop={12}
          onPress={() => {
            haptic.tick();
            updateSettings({ startCardHidden: true });
          }}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
          <Ionicons name="close" size={22} color={theme.textSecondary} />
        </Pressable>
      </View>
      {actions.map((a) => (
        <PressableScale
          key={a.title}
          accessibilityRole="button"
          accessibilityLabel={a.title}
          onPress={() => router.navigate(a.href)}
          style={[styles.action, { backgroundColor: a.soft }]}>
          <View style={[styles.icon, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name={a.icon} size={24} color={a.color} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={[styles.actionTitle, { color: a.color }]}>
              {a.title}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {a.text}
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={a.color} />
        </PressableScale>
      ))}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, lineHeight: 24 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: Radius.md, minHeight: 72 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: 2 },
  actionTitle: { fontSize: 16, lineHeight: 22 },
});
