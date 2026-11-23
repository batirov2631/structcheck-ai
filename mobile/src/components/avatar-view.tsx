/**
 * Аватар в круге: готовая картинка, своё фото или первая буква имени на цветном круге.
 * Картинка заполняет круг без растягивания (cover — лишнее по краям обрезается по центру).
 */

import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import { avatarPhotoUri } from '@/profile/avatar-files';
import { initialColor, initialOf, type Avatar, type PresetAvatarId } from '@/profile/identity';

export const PRESET_IMAGES: Record<PresetAvatarId, ImageSourcePropType> = {
  'avatar-01': require('../../assets/avatars/avatar-01.png'),
  'avatar-02': require('../../assets/avatars/avatar-02.png'),
  'avatar-03': require('../../assets/avatars/avatar-03.png'),
  'avatar-04': require('../../assets/avatars/avatar-04.png'),
  'avatar-05': require('../../assets/avatars/avatar-05.png'),
  'avatar-06': require('../../assets/avatars/avatar-06.png'),
};

interface AvatarViewProps {
  avatar: Avatar | null;
  name: string;
  size: number;
}

export function AvatarView({ avatar, name, size }: AvatarViewProps) {
  const circle = { width: size, height: size, borderRadius: size / 2 };

  if (avatar?.kind === 'preset' || avatar?.kind === 'photo') {
    const source = avatar.kind === 'preset' ? PRESET_IMAGES[avatar.id] : { uri: avatarPhotoUri(avatar.file) };
    return (
      <Image
        source={source}
        resizeMode="cover"
        style={[styles.image, circle]}
        accessibilityLabel={`Аватар: ${name}`}
      />
    );
  }

  // Буква — и для «Пропустить», и пока аватар не выбран.
  return (
    <View
      accessibilityLabel={`Аватар: буква ${initialOf(name)}`}
      style={[styles.initial, circle, { backgroundColor: initialColor(name) }]}>
      <Text style={[styles.letter, { fontSize: size * 0.42 }]} allowFontScaling={false}>
        {initialOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: '#e5e7eb' },
  initial: { alignItems: 'center', justifyContent: 'center' },
  letter: { color: '#ffffff', fontWeight: '700' },
});
