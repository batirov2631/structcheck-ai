import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { withBackButton } from '@/components/header-back-button';
import { ProfileProvider, useProfile } from '@/profile/profile-context';
import { LockScreen } from '@/security/lock-screen';
import { PinProvider, usePin } from '@/security/pin-context';

// Заставка держится, пока профиль и настройка кода читаются из памяти телефона.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <ProfileProvider>
        <PinProvider>
          <RootNavigator />
        </PinProvider>
      </ProfileProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { profile, isLoading: isProfileLoading } = useProfile();
  const { isLoading: isPinLoading, isLocked } = usePin();
  const isLoading = isProfileLoading || isPinLoading;

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  // Код включён и ещё не введён — показываем только экран ввода кода.
  if (isLocked) return <LockScreen />;

  const hasProfile = profile !== null;

  // Вкладки и настройка кода доступны только с профилем; без профиля
  // приложение само открывает «Кто вы?». Экраны выбора доступны всегда: их же
  // открывает «Изменить роль» из профиля.
  return (
    <Stack>
      {/* «/» сразу перенаправляет на главную вкладку роли или на «Кто вы?». */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Protected guard={hasProfile}>
        {/* У вкладок своя шапка — без стрелки «Назад», это главные экраны. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Кнопку «Назад» экран настройки кода рисует сам: на шаге 2 она ведёт к шагу 1. */}
        <Stack.Screen name="pin-setup" options={{ title: 'Код для входа' }} />
      </Stack.Protected>
      {/* Шапку «Кто вы?» показываем только при смене роли (см. welcome.tsx). */}
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="specialty" options={{ title: 'Специальность', ...withBackButton }} />
      <Stack.Screen name="course" options={{ title: 'Курс', ...withBackButton }} />
    </Stack>
  );
}
