import { Tabs } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';
import { Platform, StyleSheet, type ColorValue } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { GlassSurface } from '@/components/glass-surface';
import { WebTabScene } from '@/components/web-tab-scene';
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
import { FontFamily } from '@/constants/theme';
import { useTabBarHeight } from '@/hooks/use-tab-bar-height';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/profile/profile-context';

/** Своя однотонная SVG-иконка раздела: цвет — цвет вкладки, у выбранной — лёгкая заливка. */
function tabIcon(Icon: ComponentType<SectionIconProps>) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Icon color={color as string} focused={focused} />
  );
}

/** Веб: каждая вкладка в обёртке, которая прячет её, пока она не открыта. */
const webTabLayout = ({ children }: { children: ReactNode }) => <WebTabScene>{children}</WebTabScene>;

/** Стекло во всю ширину: под шапкой и под нижней панелью. */
const glassBackground = () => <GlassSurface style={StyleSheet.absoluteFill} />;

/**
 * Нижние вкладки.
 *  Студент:    Сегодня, Пары (расписание), Расчёты, Нормы, ИИ-чат, Профиль.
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
        tabBarLabelStyle: { fontSize: 10.5, fontFamily: FontFamily[700] },
        headerTransparent: true,
        headerBackground: glassBackground,
        headerShadowVisible: false,
        headerTitleStyle: { color: theme.text, fontFamily: FontFamily[700] },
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
        // В вебе — всегда сразу: прерванная анимация (быстрые нажатия) оставляла полупрозрачные экраны.
        animation: reducedMotion || Platform.OS === 'web' ? 'none' : 'fade',
      }}
      // В вебе неактивные вкладки иначе просвечивают сквозь прозрачный фон (components/web-tab-scene.tsx).
      screenLayout={Platform.OS === 'web' ? webTabLayout : undefined}>
      <Tabs.Screen
        name="today"
        // Своя цветная шапка раздела (components/section-header.tsx) — системную прячем.
        options={{
          title: 'Сегодня',
          href: onlyStudent,
          headerShown: false,
          tabBarIcon: tabIcon(TodayIcon),
          tabBarActiveTintColor: theme.todayText,
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Расписание',
          // Подпись внизу короче, чтобы все шесть вкладок влезали целиком.
          tabBarLabel: 'Пары',
          href: onlyStudent,
          headerShown: false,
          tabBarIcon: tabIcon(ScheduleIcon),
          tabBarActiveTintColor: theme.todayText,
        }}
      />
      <Tabs.Screen
        name="home"
        options={{ title: 'Главная', href: onlySpecialist, headerShown: false, tabBarIcon: tabIcon(HomeIcon) }}
      />
      {/* Цвет активной вкладки — цвет её раздела (дизайн-система «Чертёж»). */}
      <Tabs.Screen
        name="calc"
        options={{
          title: 'Расчёты',
          headerShown: false,
          tabBarIcon: tabIcon(CalcIcon),
          tabBarActiveTintColor: theme.accentText,
        }}
      />
      <Tabs.Screen
        name="norms"
        options={{
          title: 'Нормы',
          headerShown: false,
          tabBarIcon: tabIcon(NormsIcon),
          tabBarActiveTintColor: theme.normsText,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'ИИ-чат',
          headerShown: false,
          tabBarIcon: tabIcon(ChatIcon),
          tabBarActiveTintColor: theme.chatText,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Профиль', headerShown: false, tabBarIcon: tabIcon(ProfileIcon) }}
      />
    </Tabs>
  );
}
