/**
 * «С чего начать» на «Главной» — для новых пользователей (по итогам теста на 5 пользователях:
 * «много вкладок, непонятно, с чего начать»). Четыре шага с цветными значками; «Скрыть» прячет
 * группу (настройка startCardHidden, хранится на телефоне), вернуть — в Профиле → «Оформление».
 */

import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { ThemedText } from '@/components/themed-text';
import { TileColors } from '@/constants/theme';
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
    <ListSection header="С чего начать" headerAction={hide} description="Четыре шага, чтобы познакомиться с приложением">
      <ListRow
        key="beam"
        icon="calculator"
        color={TileColors.orange}
        title="1. Проверьте балку"
        subtitle="«Заполнить примером» → «Проверить»: расчёт по СП РК EN 1993-1-1"
        onPress={() => router.push('/steel-beam')}
      />
      <ListRow
        key="chat"
        icon="sparkles"
        color={TileColors.purple}
        title="2. Спросите ИИ"
        subtitle="Вопрос по нормам — ответ со ссылкой на документ и пункт"
        onPress={() => router.navigate('/chat')}
      />
      <ListRow
        key="norms"
        icon="book"
        color={TileColors.green}
        title="3. Найдите норму"
        subtitle="Поиск по СП РК и ГОСТ, подборки под курсовой"
        onPress={() => router.navigate('/norms')}
      />
      <ListRow
        key="profile"
        icon="person-circle"
        color={TileColors.gray}
        title="4. Настройте профиль"
        subtitle="Аватарка справа вверху: группа, тема, ФИО для отчётов"
        onPress={() => router.push('/profile')}
      />
    </ListSection>
  );
}
