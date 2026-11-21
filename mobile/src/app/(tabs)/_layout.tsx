import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, type ColorValue } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { GlassSurface } from '@/components/glass-surface';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} color={color as string} size={size} />
  );
}

/** Стекло во всю ширину: под шапкой и под нижней панелью. */
const glassBackground = () => <GlassSurface style={StyleSheet.absoluteFill} />;

/**
 * Нижние вкладки.
 *  Студент:    Сегодня, Расписание, Расчёты, Нормы, ИИ-чат, Профиль.
 *  Специалист: Главная, Расчёты, Нормы, ИИ-чат, Профиль.
 * Чужие для роли вкладки скрыты (href: null).
 * Шапка и панель — стеклянные и «плавают» над содержимым (экраны вкладок
 * добавляют отступы через components/tab-screen-scroll.tsx).
 */
export default function TabsLayout() {
  const theme = useTheme();
  const tabBarHeight = useTabBarHeight();
  const reducedMotion = useReducedMotion();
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
        headerTransparent: true,
        headerBackground: glassBackground,
        headerShadowVisible: false,
        headerTitleStyle: { color: theme.text },
        tabBarBackground: glassBackground,
        tabBarStyle: {
          position: 'absolute',
          height: tabBarHeight,
          backgroundColor: 'transparent',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
          elevation: 0,
        },
        sceneStyle: { backgroundColor: 'transparent' },
        // Короткое растворение при смене вкладки; при «Уменьшении движения» — сразу.
        animation: reducedMotion ? 'none' : 'fade',
      }}>
      <Tabs.Screen
        name="today"
        options={{ title: 'Сегодня', href: onlyStudent, tabBarIcon: tabIcon('today-outline') }}
      />
      <Tabs.Screen
        name="schedule"
        options={{ title: 'Расписание', href: onlyStudent, tabBarIcon: tabIcon('calendar-outline') }}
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
