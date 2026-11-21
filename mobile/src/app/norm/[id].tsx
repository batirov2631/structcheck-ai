import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SourceButton } from '@/components/source-button';
import { StatusBadge } from '@/components/status-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { CATALOG, findDocument, sectionName, specialtiesLabel } from '@/norms/catalog';
import { formatDate, isIsoDate } from '@/schedule/dates';

/** Карточка документа. */
export default function NormDocumentScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const doc = id ? findDocument(CATALOG, id) : undefined;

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

        <ThemedText type="smallBold" style={styles.sourceTitle}>
          Источник
        </ThemedText>
        <SourceButton url={doc.source} variant="primary" title={doc.number} fileId={doc.id} />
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
  sourceTitle: { fontSize: 16, marginTop: Spacing.two },
});
