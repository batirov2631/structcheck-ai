import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateTimeField } from '@/components/date-time-field';
import { HeaderBackButton } from '@/components/header-back-button';
import { haptic } from '@/hooks/haptics';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, dateToIso, formatDate, isoToDate, todayIso } from '@/schedule/dates';
import { useLessons } from '@/schedule/lessons-context';
import { validateDeadline, type DeadlineDraft } from '@/today/tasks';
import { useTasks } from '@/today/tasks-context';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
/** Добавить дедлайн (без id) или изменить существующий (?id=...). */
export default function DeadlineEditScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const { deadlines, addDeadline, updateDeadline, removeDeadline } = useTasks();
  const { lessons } = useLessons();

  const existing = params.id ? deadlines.find((d) => d.id === params.id) : undefined;

  const [initial] = useState<DeadlineDraft>(() =>
    existing
      ? { title: existing.title, subject: existing.subject, date: existing.date }
      : { title: '', subject: '', date: addDays(todayIso(), 7) },
  );
  const [draft, setDraft] = useState<DeadlineDraft>(initial);
  const [showErrors, setShowErrors] = useState(false);

  const isEdit = existing !== undefined;
  const isDirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const errors = validateDeadline(draft);

  // Предметы из расписания — чтобы выбрать одним нажатием.
  const subjects = [...new Set(lessons.map((l) => l.subject))].sort((a, b) => a.localeCompare(b, 'ru'));

  function patch(p: Partial<DeadlineDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  function goBack() {
    if (!isDirty) {
      goBackOr(router, '/today');
      return;
    }
    appAlert('Выйти без сохранения?', 'Изменения в дедлайне не сохранятся.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: () => goBackOr(router, '/today') },
    ]);
  }

  function save() {
    if (errors.title) {
      haptic.error();
      setShowErrors(true);
      return;
    }
    if (existing) updateDeadline(existing.id, draft);
    else addDeadline(draft);
    haptic.success();
    goBackOr(router, '/today');
  }

  function askDelete() {
    if (!existing) return;
    appAlert('Удалить дедлайн?', `«${existing.title}» будет удалён.`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          removeDeadline(existing.id);
          goBackOr(router, '/today');
        },
      },
    ]);
  }

  if (params.id && !existing) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={{ title: 'Дедлайн', headerLeft: () => <HeaderBackButton /> }} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Этот дедлайн уже удалён.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: isEdit ? 'Изменить дедлайн' : 'Новый дедлайн',
          headerLeft: () => <HeaderBackButton onPress={goBack} />,
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={save} hitSlop={10}>
              <Text style={[styles.headerSave, { color: theme.tint }]}>Сохранить</Text>
            </Pressable>
          ),
          gestureEnabled: !isDirty,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <Field label="Название *" error={showErrors ? errors.title : undefined}>
          <TextInput
            style={inputStyle}
            value={draft.title}
            onChangeText={(title) => patch({ title })}
            placeholder="Например, Сдать раздел 2 курсового"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="done"
          />
        </Field>

        <Field label="Дата сдачи">
          <View style={styles.dateRow}>
            <DateTimeField
              mode="date"
              value={isoToDate(draft.date)}
              displayValue={formatDate(draft.date)}
              onChange={(d) => patch({ date: dateToIso(d) })}
              accessibilityLabel="Дата сдачи"
            />
          </View>
        </Field>

        <Field label="Предмет">
          <TextInput
            style={inputStyle}
            value={draft.subject}
            onChangeText={(subject) => patch({ subject })}
            placeholder="Например, Металлические конструкции"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="done"
          />
          {subjects.length > 0 && (
            <View style={styles.chips}>
              {subjects.map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  onPress={() => patch({ subject: s })}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: draft.subject === s ? theme.primary : theme.backgroundSelected,
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    type="small"
                    style={{ color: draft.subject === s ? '#ffffff' : theme.text }}>
                    {s}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          )}
        </Field>

        <Pressable
          accessibilityRole="button"
          onPress={save}
          style={({ pressed }) => [styles.saveButton, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={styles.saveButtonText}>
            Сохранить
          </ThemedText>
        </Pressable>

        {isEdit && (
          <Pressable accessibilityRole="button" onPress={askDelete} style={styles.deleteButton}>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              Удалить дедлайн
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      {children}
      {error && (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.four },
  field: { gap: Spacing.two },
  input: {
    fontSize: 16,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  dateRow: { flexDirection: 'row' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three, borderRadius: 999 },
  headerSave: { fontSize: 17, fontWeight: '600' },
  saveButton: { paddingVertical: Spacing.three, borderRadius: 14, alignItems: 'center' },
  saveButtonText: { color: '#ffffff', fontSize: 16 },
  deleteButton: { paddingVertical: Spacing.three, alignItems: 'center' },
  pressed: { opacity: 0.6 },
});
