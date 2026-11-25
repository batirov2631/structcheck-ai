import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import { AppBackground } from '@/components/app-background';
import { AppSplash } from '@/components/app-splash';
import { withBackButton } from '@/components/header-back-button';
import { Colors, FontFamily } from '@/constants/theme';
import { FavoritesProvider } from '@/norms/favorites-context';
import { IdentityProvider, useIdentity } from '@/profile/identity-context';
import { ProfileProvider, useProfile } from '@/profile/profile-context';
import { LessonsProvider, useLessons } from '@/schedule/lessons-context';
import { LockScreen } from '@/security/lock-screen';
import { PinProvider, usePin } from '@/security/pin-context';
import { SettingsProvider, useSettings } from '@/settings/settings-context';
import { ServerWakeBanner } from '@/components/server-wake-banner';
import { AlertHost } from '@/components/app-alert';
import { TasksProvider, useTasks } from '@/today/tasks-context';

// Заставка держится, пока данные читаются из памяти телефона.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    // Корень для жестов: перетаскивание страниц скана, рамка обрезки.
    <GestureHandlerRootView style={styles.root}>
      <SettingsProvider>
        <ProfileProvider>
          <IdentityProvider>
            <LessonsProvider>
              <TasksProvider>
                <FavoritesProvider>
                  <PinProvider>
                    <ThemedNavigator />
                  </PinProvider>
                </FavoritesProvider>
              </TasksProvider>
            </LessonsProvider>
          </IdentityProvider>
        </ProfileProvider>
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Тема из настроек (Appearance.setColorScheme) сразу меняет useColorScheme во всём приложении.
 * Фон навигации прозрачный — под ним градиент (AppBackground), его видно сквозь стекло.
 */
function ThemedNavigator() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      background: 'transparent',
      card: Colors[scheme].background,
      primary: Colors[scheme].tint,
      text: Colors[scheme].text,
      border: Colors[scheme].border,
    },
  };
  // Шрифт Manrope во всей навигации (заголовки шапок, «Назад»).
  const fonts = {
    regular: { fontFamily: FontFamily[500], fontWeight: '500' as const },
    medium: { fontFamily: FontFamily[600], fontWeight: '600' as const },
    bold: { fontFamily: FontFamily[700], fontWeight: '700' as const },
    heavy: { fontFamily: FontFamily[800], fontWeight: '800' as const },
  };
  return (
    <ThemeProvider value={{ ...navTheme, fonts }}>
      <AppBackground>
        <RootNavigator />
      </AppBackground>
    </ThemeProvider>
  );
}

/**
 * Шапки обычных экранов: системные, прозрачные с размытием, заголовок — Manrope.
 * В вебе шапка непрозрачная: на iPhone содержимое само отступает под прозрачную шапку
 * (contentInsetAdjustmentBehavior), а в браузере начиналось прямо под ней — аватар «Ю» залезал на заголовок.
 */
const glassHeader =
  Platform.OS === 'web'
    ? ({
        headerTransparent: false,
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: FontFamily[700] },
        contentStyle: { backgroundColor: 'transparent' },
      } as const)
    : ({
        headerTransparent: true,
        headerBlurEffect: 'systemChromeMaterial',
        headerShadowVisible: false,
        headerTitleStyle: { fontFamily: FontFamily[700] },
        contentStyle: { backgroundColor: 'transparent' },
      } as const);

function RootNavigator() {
  // «Уменьшение движения» в iPhone — переходы между экранами без анимации.
  const reducedMotion = useReducedMotion();
  const pushAnimation = reducedMotion ? ('none' as const) : ('default' as const);
  const formAnimation = reducedMotion ? ('none' as const) : ('slide_from_bottom' as const);
  const { isLoading: isSettingsLoading } = useSettings();
  const { profile, isLoading: isProfileLoading } = useProfile();
  const { isLoading: isLessonsLoading } = useLessons();
  const { isLoading: isTasksLoading } = useTasks();
  const { isLoading: isPinLoading, isLocked } = usePin();
  const { isLoading: isIdentityLoading } = useIdentity();
  // Шрифт Manrope (@expo-google-fonts, работает в Expo Go). Не загрузился — покажем системный.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const isLoading =
    (!fontsLoaded && !fontError) ||
    isSettingsLoading ||
    isProfileLoading ||
    isIdentityLoading ||
    isLessonsLoading ||
    isTasksLoading ||
    isPinLoading;

  // Экран загрузки с логотипом показывается один раз, поверх первого экрана.
  const [splashDone, setSplashDone] = useState(false);
  const withSplash = (screen: ReactNode) => (
    <>
      {screen}
      <ServerWakeBanner />
      <AlertHost />
      {!splashDone && <AppSplash onDone={() => setSplashDone(true)} />}
    </>
  );

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  // Код включён и ещё не введён — показываем только экран ввода кода.
  if (isLocked) return withSplash(<LockScreen />);

  const hasProfile = profile !== null;

  // Вкладки и экраны поверх них доступны только с профилем; без профиля
  // приложение само открывает «Кто вы?». Экраны выбора доступны всегда: их же
  // открывает «Изменить роль» из профиля.
  return withSplash(
    <Stack screenOptions={{ ...glassHeader, animation: pushAnimation }}>
      {/* «/» сразу перенаправляет на главную вкладку роли или на «Кто вы?». */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Protected guard={hasProfile}>
        {/* У вкладок своя шапка — без стрелки «Назад», это главные экраны. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Кнопку «Назад» эти экраны рисуют сами: она спрашивает подтверждение. */}
        {/* Формы выезжают снизу — так видно, что это «создать/изменить», а не переход дальше. */}
        <Stack.Screen name="pin-setup" options={{ title: 'Код для входа', animation: formAnimation }} />
        <Stack.Screen name="lesson-edit" options={{ title: 'Пара', animation: formAnimation }} />
        <Stack.Screen name="deadline-edit" options={{ title: 'Дедлайн', animation: formAnimation }} />
        <Stack.Screen name="norm/[id]" options={{ title: 'Документ', ...withBackButton }} />
        <Stack.Screen name="calc/[id]" options={{ title: 'Расчёт', ...withBackButton }} />
        <Stack.Screen name="calc-group/[topic]" options={{ title: 'Расчёты', headerLargeTitle: true, headerLargeTitleStyle: { fontFamily: FontFamily[800] }, ...withBackButton }} />
        <Stack.Screen name="drafting" options={{ title: 'Оформление чертежей', headerLargeTitle: true, headerLargeTitleStyle: { fontFamily: FontFamily[800] }, ...withBackButton }} />
        <Stack.Screen name="drafting/[topic]" options={{ title: 'Тема', ...withBackButton }} />
        <Stack.Screen name="scan" options={{ title: 'Фото в PDF', ...withBackButton }} />
        <Stack.Screen name="steel-beam" options={{ title: 'Стальная балка', ...withBackButton }} />
        <Stack.Screen name="access-code" options={{ title: 'Код доступа', ...withBackButton }} />
        <Stack.Screen name="steel-beam-result" options={{ title: 'Результат', ...withBackButton }} />
        <Stack.Screen name="collection/[id]" options={{ title: 'Подборка', headerLargeTitle: true, headerLargeTitleStyle: { fontFamily: FontFamily[800] }, ...withBackButton }} />
        <Stack.Screen name="glossary" options={{ title: 'Словарь терминов', headerLargeTitle: true, headerLargeTitleStyle: { fontFamily: FontFamily[800] }, ...withBackButton }} />
      </Stack.Protected>
      {/* Имя и аватар: при первом входе, у пользователя из старой версии и из профиля. */}
      <Stack.Screen name="name" options={{ headerShown: false }} />
      <Stack.Screen name="avatar" options={{ title: 'Аватар', ...withBackButton }} />
      {/* Приветствие — без шапки и без свайпа назад, только кнопка «Начать». */}
      <Stack.Screen name="greeting" options={{ headerShown: false, gestureEnabled: false }} />
      {/* Шапку «Кто вы?» показываем при смене роли и при первом входе после аватара (см. welcome.tsx). */}
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      {/* Школа → Группа → Курс. У «Школы» в режиме regroup стрелки нет (см. school.tsx). */}
      <Stack.Screen name="school" options={{ title: 'Школа', ...withBackButton }} />
      <Stack.Screen name="group" options={{ title: 'Группа', ...withBackButton }} />
      <Stack.Screen name="course" options={{ title: 'Курс', ...withBackButton }} />
    </Stack>,
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
