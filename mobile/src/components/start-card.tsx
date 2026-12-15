/**
 * Группа «С чего начать» на «Главной» (по итогам теста на 5 пользователях:
 * «много вкладок, непонятно, с чего начать»). Три главных действия; «Скрыть» прячет группу навсегда
 * (настройка startCardHidden, хранится на телефоне).
 */

import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { ThemedText } from '@/components/themed-text';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/settings/settings-context';

export function StartCard() {
  const theme = useTheme();
  const { settings, updateSettings } = useSettings();
  if (settings.startCardHidden) return null;

  const hide = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Скрыть «С чего начать»"
      hitSlop={10}
      onPress={() => {
        haptic.tick();
        updateSettings({ startCardHidden: true });
      }}>
      <ThemedText style={{ color: theme.tint, fontSize: 15 }}>Скрыть</ThemedText>
    </Pressable>
  );

  return (
    <ListSection header="С чего начать" headerAction={hide}>
      <ListRow
        key="beam"
        icon="calculator-outline"
        title="Проверить балку по нормам"
        subtitle="Размеры и нагрузка — расчёт по СП РК EN 1993-1-1"
        onPress={() => router.push('/steel-beam')}
      />
      <ListRow
        key="chat"
        icon="sparkles-outline"
        title="Спросить ИИ по нормам"
        subtitle="Ответ со ссылкой на документ и пункт"
        onPress={() => router.navigate('/chat')}
      />
      <ListRow
        key="norms"
        icon="search-outline"
        title="Найти норму"
        subtitle="Поиск по СП РК, ГОСТ и другим документам"
        onPress={() => router.navigate('/norms')}
      />
    </ListSection>
  );
}
