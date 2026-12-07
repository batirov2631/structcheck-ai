/**
 * «Выберите аватар»: 6 готовых, своё фото (камера или галерея, квадрат 512 px) или «Пропустить» — буква.
 * Режимы как у экрана имени: first → «Кто вы?»; migrate → приветствие; edit → обратно в профиль.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, Stack, useCanGoBack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarView } from '@/components/avatar-view';
import { HeaderBackButton } from '@/components/header-back-button';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useContentWidth } from '@/hooks/use-content-width';
import { useTheme } from '@/hooks/use-theme';
import { pickAvatarPhoto } from '@/profile/avatar-files';
import { parseIdentityMode, PRESET_AVATARS, type Avatar } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
const COLUMNS = 3;

function sameAvatar(a: Avatar | null, b: Avatar | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export default function AvatarScreen() {
  const theme = useTheme();
  const canGoBack = useCanGoBack();
  const width = useContentWidth();
  const mode = parseIdentityMode(useLocalSearchParams<{ mode?: string }>().mode);
  const { identity, setAvatar } = useIdentity();
  const [selected, setSelected] = useState<Avatar | null>(identity?.avatar ?? null);
  const [busy, setBusy] = useState(false);

  // Без имени сюда не попасть — вернём на первый шаг.
  if (!identity) return <Redirect href={{ pathname: '/name', params: { mode } }} />;
  const name = identity.name;

  const cell = Math.floor((width - Spacing.four * 2 - Spacing.three * (COLUMNS - 1)) / COLUMNS);

  async function done(avatar: Avatar) {
    await setAvatar(avatar);
    haptic.success();
    if (mode === 'edit') goBackOr(router, '/profile');
    else if (mode === 'migrate') router.push('/greeting');
    else router.push({ pathname: '/welcome', params: { mode: 'first' } });
  }

  function uploadOwn() {
    appAlert('Своё фото', 'Фото обрежется в квадрат и сохранится только на телефоне.', [
      { text: 'Камера', onPress: () => upload('camera') },
      { text: 'Галерея', onPress: () => upload('library') },
      { text: 'Отмена', style: 'cancel' },
    ]);
  }

  async function upload(source: 'camera' | 'library') {
    setBusy(true);
    const r = await pickAvatarPhoto(source);
    setBusy(false);
    if (!r.ok) {
      if (!r.cancelled) appAlert('Фото не сохранено', r.message);
      return;
    }
    // Новое фото сразу сохраняем: файл уже лежит в папке приложения.
    const avatar: Avatar = { kind: 'photo', file: r.file };
    setSelected(avatar);
    await setAvatar(avatar);
    haptic.success();
  }

  return (
    <ThemedView style={styles.container}>
      {/* Если вход продолжили с этого шага после перезапуска, назад идти некуда — без стрелки. */}
      <Stack.Screen
        options={{ title: 'Аватар', headerLeft: canGoBack ? () => <HeaderBackButton /> : () => null }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <FadeInItem style={styles.previewRow}>
          <AvatarView avatar={selected} name={name} size={96} />
          <View style={styles.flex}>
            <ThemedText type="subtitle" style={styles.title}>
              Выберите аватар
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {name}, выберите картинку или загрузите своё фото.
            </ThemedText>
          </View>
        </FadeInItem>

        <View style={styles.grid}>
          {PRESET_AVATARS.map((id, i) => {
            const avatar: Avatar = { kind: 'preset', id };
            const isSelected = sameAvatar(selected, avatar);
            return (
              <FadeInItem key={id} index={i + 1}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Аватар ${i + 1}`}
                  onPress={() => {
                    haptic.tick();
                    setSelected(avatar);
                  }}
                  style={[
                    styles.cell,
                    { width: cell, height: cell, borderRadius: cell / 2, borderColor: isSelected ? theme.tint : 'transparent' },
                  ]}>
                  <AvatarView avatar={avatar} name={name} size={cell - 10} />
                </Pressable>
              </FadeInItem>
            );
          })}
        </View>

        {/* Своё фото хранится файлом в папке приложения — в веб-версии такой папки нет, кнопка скрыта. */}
        {Platform.OS !== 'web' && (
          <PressableScale
            accessibilityRole="button"
            disabled={busy}
            onPress={uploadOwn}
            style={[styles.secondary, { backgroundColor: theme.backgroundElement, opacity: busy ? 0.5 : 1 }]}>
            {busy ? <ActivityIndicator /> : <Ionicons name="camera-outline" size={22} color={theme.tint} />}
            <ThemedText type="smallBold">Загрузить своё фото</ThemedText>
          </PressableScale>
        )}

        <PressableScale
          accessibilityRole="button"
          disabled={selected === null || busy}
          onPress={() => selected && done(selected)}
          style={[styles.primary, { backgroundColor: theme.tint, opacity: selected === null || busy ? 0.4 : 1 }]}>
          <ThemedText type="smallBold" style={styles.primaryText}>
            {mode === 'edit' ? 'Сохранить' : 'Далее'}
          </ThemedText>
        </PressableScale>

        {mode !== 'edit' && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => done({ kind: 'initial' })} hitSlop={8}>
            <ThemedText style={[styles.skip, { color: theme.tint }]}>Пропустить</ThemedText>
          </Pressable>
        )}
        {mode === 'edit' && (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => done({ kind: 'initial' })} hitSlop={8}>
            <ThemedText style={[styles.skip, { color: theme.tint }]}>Без картинки — первая буква имени</ThemedText>
          </Pressable>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1, gap: Spacing.one },
  title: { fontSize: 24, lineHeight: 30 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  cell: { alignItems: 'center', justifyContent: 'center', borderWidth: 3 },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: 14,
    borderRadius: 14,
  },
  primary: { alignItems: 'center', paddingVertical: 16, borderRadius: 14 },
  primaryText: { color: '#ffffff', fontSize: 17 },
  skip: { textAlign: 'center', fontSize: 16 },
});
