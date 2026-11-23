/**
 * Верх главных экранов: «С возвращением, <имя>» и строка «Студент · РПЗС · 2 курс».
 * Сразу после экрана «Добро пожаловать» приветствие не повторяем — только со следующего запуска.
 */

import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useIdentity } from '@/profile/identity-context';
import { profileSummary } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';

export function ProfileBadge() {
  const { profile } = useProfile();
  const { identity, greetedThisSession } = useIdentity();
  if (profile === null) return null;
  return (
    <>
      {identity?.welcomed && !greetedThisSession && (
        <ThemedText type="small" themeColor="textSecondary">
          С возвращением, {identity.name}
        </ThemedText>
      )}
      <ThemedText type="smallBold" themeColor="textSecondary" style={styles.text}>
        {profileSummary(profile)}
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16 },
});
