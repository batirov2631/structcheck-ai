import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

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

  // Stack.Protected сам переключает экраны: нет профиля — открыт выбор роли,
  // профиль выбран — открыта главная, и «назад» к выбору роли не ведёт.
  return (
    <Stack screenOptions={{ headerBackTitle: 'Назад' }}>
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="index" options={{ title: 'StructCheck AI' }} />
        <Stack.Screen name="profile" options={{ title: 'Профиль' }} />
        <Stack.Screen name="pin-setup" options={{ title: 'Код для входа' }} />
      </Stack.Protected>
      <Stack.Protected guard={!hasProfile}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="specialty" options={{ title: 'Специальность' }} />
        <Stack.Screen name="course" options={{ title: 'Курс' }} />
      </Stack.Protected>
    </Stack>
  );
}
