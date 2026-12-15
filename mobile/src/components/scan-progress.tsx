/**
 * Окно «ИИ распознаёт…» поверх экрана, пока сервер читает фото расписания:
 * превью фото, по нему сверху вниз проходит «сканирующая» линия, подпись и «Отмена».
 * «Отмена» закрывает окно сразу; ответ сервера, если придёт позже, не используется.
 */

import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';

import { Reveal, ScanLine } from '@/components/reveal';
import { useTheme } from '@/hooks/use-theme';

interface ScanProgressProps {
  /** Фото для превью (data: или file: URI); null — окно скрыто. */
  uri: string | null;
  onCancel: () => void;
}

const PREVIEW_HEIGHT = 300;

export function ScanProgress({ uri, onCancel }: ScanProgressProps) {
  const theme = useTheme();
  const [height, setHeight] = useState(PREVIEW_HEIGHT);
  // Последнее фото держим, пока окно гаснет (иначе на полсекунды видна пустая рамка).
  const [lastUri, setLastUri] = useState(uri);
  if (uri !== null && uri !== lastUri) setLastUri(uri);
  const shownUri = uri ?? lastUri;

  return (
    <Modal visible={uri !== null} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Reveal dy={0} scaleFrom={0.94} duration={240} style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.preview} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
            {shownUri && <Image source={{ uri: shownUri }} style={styles.image} resizeMode="cover" accessibilityIgnoresInvertColors />}
            <ScanLine color={theme.tint} height={height} />
          </View>
          <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
            ИИ распознаёт…
          </Text>
          <Text style={[styles.caption, { color: theme.textSecondary }]}>Обычно 10–30 секунд</Text>
          <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={8} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <Text style={[styles.cancelText, { color: theme.tint }]}>Отмена</Text>
          </Pressable>
        </Reveal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, borderRadius: 22, padding: 16, alignItems: 'center', gap: 4 },
  preview: { width: '100%', height: PREVIEW_HEIGHT, borderRadius: 14, overflow: 'hidden', backgroundColor: '#00000010', marginBottom: 12 },
  image: { width: '100%', height: '100%' },
  title: { fontSize: 17, fontWeight: '600' },
  caption: { fontSize: 13 },
  cancel: { marginTop: 10, paddingVertical: 8, paddingHorizontal: 20 },
  cancelText: { fontSize: 17 },
  pressed: { opacity: 0.5 },
});
