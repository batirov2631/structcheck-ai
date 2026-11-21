import { Tabs } from 'expo-router';
import type { ComponentType } from 'react';
import { StyleSheet, type ColorValue } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { GlassSurface } from '@/components/glass-surface';
import {
  CalcIcon,
  ChatIcon,
  HomeIcon,
  NormsIcon,
  ProfileIcon,
  ScheduleIcon,
  TodayIcon,
  type SectionIconProps,
} from '@/components/icons/section-icons';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

/** Своя SVG-иконка раздела: линия — цвет вкладки, второй тон — акцент темы (ярче у выбранной). */
function tabIcon(Icon: ComponentType<SectionIconProps>, accent: string) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Icon color={color as string} accent={accent} focused={focused} />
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
  const a = theme.accent;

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
        options={{ title: 'Сегодня', href: onlyStudent, tabBarIcon: tabIcon(TodayIcon, a) }}
      />
      <Tabs.Screen
        name="schedule"
        options={{ title: 'Расписание', href: onlyStudent, tabBarIcon: tabIcon(ScheduleIcon, a) }}
      />
      <Tabs.Screen
        name="home"
        options={{ title: 'Главная', href: onlySpecialist, tabBarIcon: tabIcon(HomeIcon, a) }}
      />
      <Tabs.Screen name="calc" options={{ title: 'Расчёты', tabBarIcon: tabIcon(CalcIcon, a) }} />
      <Tabs.Screen name="norms" options={{ title: 'Нормы', tabBarIcon: tabIcon(NormsIcon, a) }} />
      <Tabs.Screen name="chat" options={{ title: 'ИИ-чат', tabBarIcon: tabIcon(ChatIcon, a) }} />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Профиль', tabBarIcon: tabIcon(ProfileIcon, a) }}
      />
    </Tabs>
  );
}
