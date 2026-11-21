/**
 * Кнопка «Открыть источник». Пока ссылка проверяется или файл скачивается —
 * крутится индикатор и повторное нажатие не срабатывает.
 *
 * primary — синяя кнопка (главная на карточке документа),
 * secondary — светлая кнопка с рамкой (список источников внизу темы).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { siteName } from '@/norms/catalog';
import { openLink, type OpenLinkOptions } from '@/norms/open-link';

interface SourceButtonProps extends OpenLinkOptions {
  url: string;
  variant?: 'primary' | 'secondary';
  /** Текст кнопки. По умолчанию «Открыть источник». */
  label?: string;
}

export function SourceButton({
  url,
  variant = 'secondary',
  label = 'Открыть источник',
  title,
  fileId,
}: SourceButtonProps) {
  const theme = useTheme();
  const [isOpening, setIsOpening] = useState(false);
  const isPrimary = variant === 'primary';
  const fg = isPrimary ? '#ffffff' : theme.tint;

  async function open() {
    setIsOpening(true);
    try {
      await openLink(url, { title, fileId });
    } finally {
      setIsOpening(false);
    }
  }

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${siteName(url)}`}
      accessibilityState={{ busy: isOpening }}
      disabled={isOpening}
      onPress={open}
      style={({ pressed }) => [
        styles.button,
        isPrimary
          ? { backgroundColor: theme.primary }
          : { backgroundColor: theme.backgroundElement, borderColor: theme.tint, borderWidth: 1 },
        (pressed || isOpening) && styles.pressed,
      ]}>
      {isOpening ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Ionicons name="open-outline" size={20} color={fg} />
      )}
      <View style={styles.texts}>
        <ThemedText type="smallBold" style={[styles.label, { color: fg }]}>
          {isOpening ? 'Открываю…' : label}
        </ThemedText>
        <ThemedText
          type="small"
          numberOfLines={1}
          style={[styles.site, { color: isPrimary ? 'rgba(255,255,255,0.85)' : theme.textSecondary }]}>
          {siteName(url)}
        </ThemedText>
      </View>
      {!isPrimary && <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
  },
  texts: { flex: 1 },
  label: { fontSize: 16 },
  site: { fontSize: 13, lineHeight: 18 },
  pressed: { opacity: 0.6 },
});
