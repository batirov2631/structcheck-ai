/**
 * Аватарка в правом углу крупного заголовка вкладки (как в App Store): открывает «Профиль».
 */

import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { AvatarView } from '@/components/avatar-view';
import { useIdentity } from '@/profile/identity-context';

export function ProfileButton({ size = 36 }: { size?: number }) {
  const { identity } = useIdentity();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Профиль и настройки"
      hitSlop={8}
      onPress={() => router.push('/profile')}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <AvatarView avatar={identity?.avatar ?? null} name={identity?.name ?? ''} size={size} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999 },
  pressed: { opacity: 0.6 },
});
