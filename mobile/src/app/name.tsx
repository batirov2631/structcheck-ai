/**
 * «Как вас зовут?» — первый шаг входа. Режимы:
 *  - first:   первый запуск → дальше «Выберите аватар» → «Кто вы?» …;
 *  - migrate: пользователь из старой версии (профиль есть, имени нет) → аватар → приветствие;
 *  - edit:    «Изменить имя» из профиля → обратно в профиль.
 */

import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HeaderBackButton } from '@/components/header-back-button';
import { Logo } from '@/components/logo';
import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { NAME_MAX, parseIdentityMode, validateName } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { goBackOr } from '@/navigation/safe-nav';

export default function NameScreen() {
  const theme = useTheme();
  const mode = parseIdentityMode(useLocalSearchParams<{ mode?: string }>().mode);
  const { identity, setName } = useIdentity();
  const [draft, setDraft] = useState(identity?.name ?? '');
  const [showError, setShowError] = useState(false);
  const error = validateName(draft);
  const isEdit = mode === 'edit';

  async function next() {
    if (error) {
      haptic.error();
      setShowError(true);
      return;
    }
    await setName(draft);
    if (isEdit) {
      haptic.success();
      goBackOr(router, '/profile');
      return;
    }
    router.push({ pathname: '/avatar', params: { mode } });
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={
          isEdit
            ? { headerShown: true, title: 'Имя', headerLeft: () => <HeaderBackButton /> }
            : // Первый шаг: идти назад некуда — шапки нет.
              { headerShown: false }
        }
      />
      <KeyboardAvoidingView behavior="padding" style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          {!isEdit && (
            <FadeInItem style={styles.brand}>
              <Logo size={64} />
              <ThemedText type="subtitle">StructCheck AI</ThemedText>
            </FadeInItem>
          )}
          <FadeInItem index={1} style={styles.field}>
            <ThemedText type="subtitle" style={styles.question}>
              {isEdit ? 'Ваше имя' : 'Как вас зовут?'}
            </ThemedText>
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                if (showError) setShowError(false);
              }}
              placeholder="Имя"
              placeholderTextColor={theme.textSecondary}
              autoFocus
              autoComplete="given-name"
              textContentType="givenName"
              autoCapitalize="words"
              maxLength={NAME_MAX + 10}
              returnKeyType="next"
              onSubmitEditing={next}
              accessibilityLabel="Имя"
              style={[
                styles.input,
                { color: theme.text, backgroundColor: theme.backgroundElement },
                showError && error ? { borderColor: theme.danger } : null,
              ]}
            />
            <ThemedText type="small" themeColor={showError && error ? 'danger' : 'textSecondary'}>
              {showError && error ? error : 'Так приложение будет к вам обращаться. Имя хранится только на телефоне.'}
            </ThemedText>
          </FadeInItem>

          <FadeInItem index={2}>
            <PressableScale
              accessibilityRole="button"
              onPress={next}
              style={[styles.button, { backgroundColor: theme.tint }]}>
              <ThemedText type="smallBold" style={styles.buttonText}>
                {isEdit ? 'Сохранить' : 'Далее'}
              </ThemedText>
            </PressableScale>
          </FadeInItem>
          <View style={styles.spacer} />
        </SafeAreaView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.four, gap: Spacing.four },
  brand: { gap: Spacing.three },
  field: { gap: Spacing.two },
  question: { fontSize: 26, lineHeight: 34 },
  input: {
    fontSize: 20,
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  button: { alignItems: 'center', paddingVertical: 16, borderRadius: 14 },
  buttonText: { color: '#ffffff', fontSize: 17 },
  spacer: { height: Spacing.five },
});
