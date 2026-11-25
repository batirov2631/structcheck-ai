/**
 * Текст, в котором термины словаря подчёркнуты пунктиром. Нажатие на термин — коротко, что он значит,
 * и кнопка «Весь словарь».
 */

import { router } from 'expo-router';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { findTerm, highlightTerms } from '@/norms/study';

import { appAlert } from '@/components/app-alert';
interface GlossaryTextProps {
  text: string;
  type?: ThemedTextProps['type'];
  themeColor?: ThemedTextProps['themeColor'];
  style?: StyleProp<TextStyle>;
}

export function showTerm(termId: string) {
  const term = findTerm(termId);
  if (!term) return;
  haptic.tick();
  appAlert(term.term, term.definition, [
    { text: 'Весь словарь', onPress: () => router.push('/glossary') },
    { text: 'Понятно', style: 'cancel' },
  ]);
}

export function GlossaryText({ text, type, themeColor, style }: GlossaryTextProps) {
  const theme = useTheme();
  const parts = highlightTerms(text);
  return (
    <ThemedText type={type} themeColor={themeColor} style={style}>
      {parts.map((p, i) =>
        p.termId ? (
          <Text
            key={i}
            accessibilityRole="button"
            accessibilityHint="Что значит этот термин"
            onPress={() => showTerm(p.termId!)}
            style={{
              textDecorationLine: 'underline',
              textDecorationStyle: 'dotted',
              textDecorationColor: theme.tint,
            }}>
            {p.text}
          </Text>
        ) : (
          <Text key={i}>{p.text}</Text>
        ),
      )}
    </ThemedText>
  );
}
