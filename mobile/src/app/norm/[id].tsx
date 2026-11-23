import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DocAiSection } from '@/components/doc-ai-section';
import { GlossaryText } from '@/components/glossary-text';
import { LevelBadge } from '@/components/norms-study';
import { SourceButton } from '@/components/source-button';
import { BrokenFileBadge, StatusBadge } from '@/components/status-badge';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import {
  CATALOG,
  fileLabel,
  findDocument,
  isFileBroken,
  isGost,
  sectionName,
  specialtiesLabel,
  type NormDocument,
} from '@/norms/catalog';
import { useFavorites } from '@/norms/favorites-context';
import { useRecentNorms } from '@/norms/recent-context';
import { formatDate, isIsoDate } from '@/schedule/dates';

/** Карточка документа. */
export default function NormDocumentScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const doc = id ? findDocument(CATALOG, id) : undefined;
  const { isFavorite, toggle } = useFavorites();
  const { markOpened } = useRecentNorms();

  // Открыли карточку — документ попадает в «Недавно открытые».
  const docId = doc?.id;
  useEffect(() => {
    if (docId) markOpened(docId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- только при смене документа
  }, [docId]);

  if (!doc) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Документ не найден.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const favorite = isFavorite(doc.id);

  return (
    <ThemedView style={styles.container}>
      {/* Звёздочка в шапке: добавить в «Избранное» / убрать. */}
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={favorite ? 'Убрать из избранного' : 'Добавить в избранное'}
              accessibilityState={{ selected: favorite }}
              hitSlop={10}
              onPress={() => {
                haptic.tick();
                toggle(doc.id);
              }}>
              <Ionicons
                name={favorite ? 'star' : 'star-outline'}
                size={24}
                color={favorite ? theme.accent : theme.tint}
              />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <ThemedText type="smallBold" style={styles.number}>
            {doc.number}
          </ThemedText>
          <GlossaryText text={doc.title} style={styles.title} />
          <View style={styles.badges}>
            {!isGost(doc) && <LevelBadge doc={doc} />}
            <StatusBadge doc={doc} />
            {isFileBroken(doc) && <BrokenFileBadge />}
          </View>
        </View>

        <ThemedView type="backgroundElement" style={styles.card}>
          <Row label="Группа" value={sectionName(CATALOG, doc.section) + (doc.subgroup ? ` · ${doc.subgroup}` : '')} />
          {doc.siteSection && <Row label="Раздел ЕГФНТД" value={doc.siteSection} />}
          {doc.edition != null && <Row label="Редакция" value={String(doc.edition)} />}
          {doc.siteCode && <Row label="Обозначение на сайте" value={doc.siteCode} />}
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

        {/* «Кратко о документе» и «Спросить ИИ» — только для проиндексированных документов. */}
        <DocAiSection docId={doc.id} />

        <ThemedText type="smallBold" style={styles.sourceTitle}>
          {doc.file ? 'Официальный файл (ЕГФНТД)' : 'Источник'}
        </ThemedText>
        <OfficialFile doc={doc} />
        <ThemedText type="small" themeColor="textSecondary">
          {doc.file
            ? `Ссылка проверена ${doc.checked && isIsoDate(doc.checked) ? formatDate(doc.checked) : ''}. Нужен интернет. ` +
              'Архивы ZIP iPhone сохранит в «Файлы» — откройте их там. «Размещён в ЕГФНТД» не значит «действует»: ' +
              'редакцию сверяйте по АГСК-1 на ksm.kz.'
            : 'Нужен интернет. Файлы Word и «скачиваемые» PDF откроются в просмотрщике iPhone. Перед ' +
              'использованием сверьте редакцию в официальном каталоге (ksm.kz).'}
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

/** Кнопка «Открыть» с официальным файлом; битая ссылка — надпись вместо кнопки. Плюс национальные приложения. */
function OfficialFile({ doc }: { doc: NormDocument }) {
  if (!doc.file) return <SourceButton url={doc.source} variant="primary" title={doc.number} fileId={doc.id} />;
  return (
    <View style={styles.files}>
      {doc.file.working ? (
        <SourceButton
          url={doc.file.url}
          variant="primary"
          label={`Открыть (${fileLabel(doc.file)})`}
          title={doc.number}
          fileId={doc.id}
        />
      ) : (
        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold">Файл на сайте недоступен</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            При проверке сайт ответил ошибкой {doc.file.httpStatus ?? ''}. Документ размещён в каталоге ЕГФНТД, но
            ссылка на файл не работает.
          </ThemedText>
        </ThemedView>
      )}
      {(doc.annexes ?? []).map((a, i) =>
        a.working ? (
          <SourceButton
            key={a.url}
            url={a.url}
            label={`Национальное приложение${(doc.annexes?.length ?? 0) > 1 ? ` ${i + 1}` : ''} (${fileLabel(a)})`}
            title={`НП к ${doc.number}`}
            fileId={`${doc.id}-np${i + 1}`}
          />
        ) : (
          <ThemedText key={a.url} type="small" themeColor="textSecondary">
            Национальное приложение: файл на сайте недоступен.
          </ThemedText>
        ),
      )}
    </View>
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
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.one },
  files: { gap: Spacing.two },
});
