/**
 * Строка «Студент · РПЗС · 2 курс» для верха главных экранов.
 */

import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { profileSummary } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';

export function ProfileBadge() {
  const { profile } = useProfile();
  if (profile === null) return null;
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.text}>
      {profileSummary(profile)}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 16 },
});
