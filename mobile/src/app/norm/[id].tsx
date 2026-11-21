import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CATALOG, findDocument, sectionName, specialtiesLabel } from '@/norms/catalog';
import { openLink } from '@/norms/open-link';
import { formatDate, isIsoDate } from '@/schedule/dates';

/** Карточка документа. */
export default function NormDocumentScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const doc = id ? findDocument(CATALOG, id) : undefined;
  const [isOpening, setIsOpening] = useState(false);

  if (!doc) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Документ не найден.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <ThemedText type="smallBold" style={styles.number}>
            {doc.number}
          </ThemedText>
          <ThemedText style={styles.title}>{doc.title}</ThemedText>
          <StatusBadge doc={doc} />
        </View>

        <ThemedView type="backgroundElement" style={styles.card}>
          <Row label="Раздел" value={sectionName(CATALOG, doc.section)} />
          <Row label="Специальности" value={specialtiesLabel(CATALOG, doc.specialties)} />
          {doc.inForceFrom && (
            <Row
              label="Действует с"
              value={isIsoDate(doc.inForceFrom) ? formatDate(doc.inForceFrom) : doc.inForceFrom}
            />
          )}
        </ThemedView>

        {doc.note && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="small" themeColor="textSecondary">
              Примечание
            </ThemedText>
            <ThemedText type="small">{doc.note}</ThemedText>
          </ThemedView>
        )}

        <Pressable
          accessibilityRole="link"
          accessibilityState={{ busy: isOpening }}
          disabled={isOpening}
          onPress={async () => {
            setIsOpening(true);
            try {
              await openLink(doc.source, { title: doc.number, fileId: doc.id });
            } finally {
              setIsOpening(false);
            }
          }}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.tint },
            (pressed || isOpening) && styles.pressed,
          ]}>
          {isOpening ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Ionicons name="open-outline" size={20} color="#ffffff" />
          )}
          <ThemedText type="smallBold" style={styles.buttonText}>
            {isOpening ? 'Открываю…' : 'Открыть источник'}
          </ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary" style={styles.url} selectable>
          {doc.source}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Нужен интернет. Файлы Word и «скачиваемые» PDF откроются в просмотрщике iPhone. Перед
          использованием сверьте редакцию в официальном каталоге (ksm.kz).
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="small" style={styles.rowValue}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  head: { gap: Spacing.two },
  number: { fontSize: 20, lineHeight: 28 },
  title: { fontSize: 17, lineHeight: 24 },
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  row: { gap: 2 },
  rowValue: { fontWeight: 600 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: 12,
  },
  buttonText: { color: '#ffffff', fontSize: 16 },
  url: { fontSize: 12 },
  pressed: { opacity: 0.6 },
});
