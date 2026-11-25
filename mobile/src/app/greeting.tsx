/**
 * «Добро пожаловать, <имя>!» — один раз, после первой настройки (и у пользователя из старой версии
 * после выбора имени и аватара). Дальше на главной — «С возвращением, <имя>».
 */

import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvatarView } from '@/components/avatar-view';
import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useIdentity } from '@/profile/identity-context';
import { profileSummary } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { homeRouteFor } from '@/profile/use-finish-onboarding';
import { resetTo } from '@/navigation/safe-nav';

/** В вебе без анимации появления (Reanimated в браузере сдвигает элементы на время анимации). */
const WEB = Platform.OS === 'web';

export default function GreetingScreen() {
  const theme = useTheme();
  const { identity, markWelcomed } = useIdentity();
  const { profile } = useProfile();
  const [leaving, setLeaving] = useState(false);

  if (!identity || !profile) return <Redirect href="/" />;

  async function start() {
    if (leaving || !profile) return;
    setLeaving(true);
    haptic.success();
    await markWelcomed();
    // Экраны входа убираем из истории — «назад» с главной к ним не ведёт.
    // Если истории нет (приветствие открылось сразу после запуска) — просто открываем главную.
    resetTo(router, homeRouteFor(profile.role));
  }

  // При «Уменьшении движения» в iPhone reanimated сам показывает всё сразу, без анимации.
  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Animated.View entering={WEB ? undefined : ZoomIn.springify().damping(14)}>
            <AvatarView avatar={identity.avatar} name={identity.name} size={132} />
          </Animated.View>
          <Animated.View entering={WEB ? undefined : FadeInDown.delay(200).duration(400)}>
            <ThemedText type="title" style={styles.title}>
              Добро пожаловать, {identity.name}!
            </ThemedText>
          </Animated.View>
          <Animated.View entering={WEB ? undefined : FadeInDown.delay(380).duration(400)}>
            <ThemedText themeColor="textSecondary" style={styles.summary}>
              {profileSummary(profile)}
            </ThemedText>
          </Animated.View>
        </View>

        <Animated.View entering={WEB ? undefined : FadeInDown.delay(560).duration(400)}>
          <PressableScale
            accessibilityRole="button"
            disabled={leaving}
            onPress={start}
            style={[styles.button, { backgroundColor: theme.tint }]}>
            <ThemedText type="smallBold" style={styles.buttonText}>
              Начать
            </ThemedText>
          </PressableScale>
        </Animated.View>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: Spacing.four, paddingBottom: Spacing.four },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.four },
  title: { textAlign: 'center', fontSize: 32, lineHeight: 40 },
  summary: { textAlign: 'center', fontSize: 17 },
  button: { alignItems: 'center', paddingVertical: 16, borderRadius: 14 },
  buttonText: { color: '#ffffff', fontSize: 17 },
});
