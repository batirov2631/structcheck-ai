import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, type ColorValue } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} color={color as string} size={size} />
  );
}

/**
 * Нижние вкладки.
 *  Студент:    Сегодня, Расписание, Расчёт, Нормы, Профиль.
 *  Специалист: Главная, Расчёт, Нормы, Профиль.
 * Чужие для роли вкладки скрыты (href: null).
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { profile } = useProfile();
  const isStudent = profile?.role === 'student';

  const onlyStudent = isStudent ? undefined : null;
  const onlySpecialist = isStudent ? null : undefined;

  return (
    // Какая вкладка открывается первой, решает адрес: /today у студента, /home у специалиста
    // (см. app/index.tsx и use-finish-onboarding.ts).
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: theme.tint,
        tabBarInactiveTintColor: theme.textSecondary,
      }}>
      <Tabs.Screen
        name="today"
        options={{ title: 'Сегодня', href: onlyStudent, tabBarIcon: tabIcon('today-outline') }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Расписание',
          href: onlyStudent,
          tabBarIcon: tabIcon('calendar-outline'),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Добавить пару"
              hitSlop={10}
              onPress={() => router.push('/lesson-edit')}
              style={styles.headerButton}>
              <Ionicons name="add" size={28} color={theme.tint} />
            </Pressable>
          ),
        }}
      />
      <Tabs.Screen
        name="home"
        options={{ title: 'Главная', href: onlySpecialist, tabBarIcon: tabIcon('home-outline') }}
      />
      <Tabs.Screen
        name="calc"
        options={{ title: 'Расчёты', tabBarIcon: tabIcon('calculator-outline') }}
      />
      <Tabs.Screen name="norms" options={{ title: 'Нормы', tabBarIcon: tabIcon('book-outline') }} />
      <Tabs.Screen
        name="chat"
        options={{ title: 'ИИ-чат', tabBarIcon: tabIcon('chatbubbles-outline') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Профиль', tabBarIcon: tabIcon('person-circle-outline') }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerButton: { paddingHorizontal: 12 },
});
