import { Tabs } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { FloatingTabBar } from '@/components/floating-tab-bar';
import { WebTabScene } from '@/components/web-tab-scene';

/** Веб: каждая вкладка в обёртке, которая прячет её, пока она не открыта. */
const webTabLayout = ({ children }: { children: ReactNode }) => <WebTabScene>{children}</WebTabScene>;

/**
 * Четыре вкладки (редизайн в стиле iOS): Главная, Расчёты, Нормы, ИИ.
 * Профиль — аватарка в углу крупного заголовка каждой вкладки (app/profile.tsx).
 * Нижняя панель своя — плавающий овал со стеклом (components/floating-tab-bar.tsx);
 * экраны сами рисуют крупный заголовок и отступ под панель.
 */
export default function TabsLayout() {
  const reducedMotion = useReducedMotion();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
        // Короткое растворение при смене вкладки; при «Уменьшении движения» и в вебе — сразу.
        animation: reducedMotion || Platform.OS === 'web' ? 'none' : 'fade',
      }}
      // В вебе неактивные вкладки иначе просвечивают сквозь прозрачный фон (components/web-tab-scene.tsx).
      screenLayout={Platform.OS === 'web' ? webTabLayout : undefined}>
      <Tabs.Screen name="home" options={{ title: 'Главная' }} />
      <Tabs.Screen name="calc" options={{ title: 'Расчёты' }} />
      <Tabs.Screen name="norms" options={{ title: 'Нормы' }} />
      <Tabs.Screen name="chat" options={{ title: 'ИИ' }} />
    </Tabs>
  );
}
