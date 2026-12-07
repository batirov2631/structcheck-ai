/**
 * «Сервер ИИ запускается, до 1 минуты…» — пока бесплатный сервер на Render просыпается
 * (api/fetch.ts повторяет запрос сам). В веб-версии сервер будим заранее, при открытии приложения.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useSyncExternalStore } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isServerWaking, subscribeServerWaking } from '@/api/fetch';
import { warmUpServer } from '@/chat/client';
import { WEB_SERVER_URL } from '@/chat/use-server-address';

export function ServerWakeBanner() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const waking = useSyncExternalStore(subscribeServerWaking, isServerWaking, isServerWaking);

  useEffect(() => {
    // Тихо будим сервер сразу (без баннера): пока человек вводит данные, он успеет проснуться.
    if (WEB_SERVER_URL) void warmUpServer(WEB_SERVER_URL);
  }, []);

  if (!waking) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + Spacing.two }]}>
      <View style={[styles.banner, { backgroundColor: theme.navy }]}>
        <ActivityIndicator color="#FFFFFF" size="small" />
        <Ionicons name="cloud-outline" size={16} color="#FFFFFF" />
        <ThemedText type="smallBold" style={styles.text}>
          Сервер ИИ запускается, до 1 минуты…
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 1000 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.xl,
    marginHorizontal: Spacing.three,
  },
  text: { color: '#FFFFFF' },
});
