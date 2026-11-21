import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { ProfileProvider, useProfile } from '@/profile/profile-context';

// Заставка держится, пока профиль читается из памяти телефона.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <ProfileProvider>
        <RootNavigator />
      </ProfileProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { profile, isLoading } = useProfile();

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  const hasProfile = profile !== null;

  // Stack.Protected сам переключает экраны: нет профиля — открыт выбор роли,
  // профиль выбран — открыта главная, и «назад» к выбору роли не ведёт.
  return (
    <Stack screenOptions={{ headerBackTitle: 'Назад' }}>
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="index" options={{ title: 'StructCheck AI' }} />
      </Stack.Protected>
      <Stack.Protected guard={!hasProfile}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="specialty" options={{ title: 'Специальность' }} />
      </Stack.Protected>
    </Stack>
  );
}
