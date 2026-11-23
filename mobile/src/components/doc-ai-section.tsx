/**
 * Блок «ИИ по документу» в карточке нормы: «Кратко о документе» и «Спросить ИИ про этот документ».
 * Только для документов, которые проиндексированы на сервере ноутбука (npm run index:norms).
 * Пересказ и ответы — по тексту документа; пометка «сверяйтесь с оригиналом» всегда видна.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { fetchSummary } from '@/norms/ai-client';
import { useIndexedDocs } from '@/norms/use-indexed-docs';

/** Пересказы, полученные за этот запуск: повторно не спрашиваем. */
const summaries = new Map<string, { summary: string; note: string }>();

export function DocAiSection({ docId }: { docId: string }) {
  const theme = useTheme();
  const { state, retry, serverUrl } = useIndexedDocs();
  const [summary, setSummary] = useState(() => summaries.get(docId) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading' || state.status === 'no-server') return null;
  if (state.status === 'error') {
    return (
      <Pressable accessibilityRole="button" onPress={retry} style={styles.offline}>
        <Ionicons name="cloud-offline-outline" size={16} color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
          ИИ по документу недоступен: сервер на ноутбуке не отвечает. Нажмите, чтобы проверить ещё раз.
        </ThemedText>
      </Pressable>
    );
  }
  if (!state.docIds.has(docId) || !state.ready) return null;

  async function loadSummary() {
    if (!serverUrl || loading) return;
    setLoading(true);
    setError(null);
    const r = await fetchSummary(serverUrl, docId);
    setLoading(false);
    if (!r.ok) {
      haptic.error();
      setError(r.message);
      return;
    }
    const value = { summary: r.summary, note: r.note };
    summaries.set(docId, value);
    setSummary(value);
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <View style={styles.titleRow}>
        <Ionicons name="sparkles-outline" size={18} color={theme.tint} />
        <ThemedText type="smallBold" style={styles.title}>
          ИИ по документу
        </ThemedText>
      </View>

      {summary ? (
        <View style={styles.summary}>
          <ThemedText type="small" style={[styles.note, { color: theme.accent }]}>
            {summary.note || 'Пересказ ИИ по тексту документа — сверяйтесь с оригиналом.'}
          </ThemedText>
          <ThemedText type="small" selectable>
            {summary.summary}
          </ThemedText>
        </View>
      ) : (
        <PressableScale
          accessibilityRole="button"
          disabled={loading}
          onPress={loadSummary}
          style={[styles.button, { borderColor: theme.tint }]}>
          {loading ? <ActivityIndicator size="small" /> : <Ionicons name="reader-outline" size={18} color={theme.tint} />}
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {loading ? 'Читаю документ…' : 'Кратко о документе'}
          </ThemedText>
        </PressableScale>
      )}
      {error && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      )}

      <PressableScale
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/doc-ask/[id]', params: { id: docId } })}
        style={[styles.button, styles.primary, { backgroundColor: theme.primary }]}>
        <Ionicons name="chatbubbles-outline" size={18} color="#ffffff" />
        <ThemedText type="smallBold" style={styles.white}>
          Спросить ИИ про этот документ
        </ThemedText>
      </PressableScale>
      <ThemedText type="small" themeColor="textSecondary">
        ИИ отвечает только по тексту этого документа и называет пункт. Нужен запущенный сервер на ноутбуке.
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  title: { fontSize: 16 },
  summary: { gap: Spacing.one },
  note: { fontWeight: '600' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  primary: { borderWidth: 0 },
  white: { color: '#ffffff' },
  offline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
});
