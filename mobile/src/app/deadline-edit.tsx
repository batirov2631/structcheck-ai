import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { DateTimeField } from '@/components/date-time-field';
import { FormSheetHeader } from '@/components/form-sheet-header';
import { PressableScale } from '@/components/motion';
import { SubjectField } from '@/components/subject-picker';
import { haptic } from '@/hooks/haptics';
import { useFocusAfterOpen } from '@/hooks/use-focus-after-open';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, dateToIso, formatDate, isoToDate, todayIso } from '@/schedule/dates';
import { validateDeadline, type DeadlineDraft } from '@/today/tasks';
import { useTasks } from '@/today/tasks-context';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
/** Добавить дедлайн (без id) или изменить существующий (?id=...). */
export default function DeadlineEditScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const { deadlines, addDeadline, updateDeadline, removeDeadline } = useTasks();

  const existing = params.id ? deadlines.find((d) => d.id === params.id) : undefined;

  const [initial] = useState<DeadlineDraft>(() =>
    existing
      ? { title: existing.title, subject: existing.subject, date: existing.date }
      : { title: '', subject: '', date: addDays(todayIso(), 7) },
  );
  const [draft, setDraft] = useState<DeadlineDraft>(initial);
  const [showErrors, setShowErrors] = useState(false);

  const isEdit = existing !== undefined;
  // Новый дедлайн: поле «Название» получает фокус, когда окно уже открылось (клавиатура не дёргает экран).
  const titleRef = useRef<ComponentRef<typeof TextInput>>(null);
  useFocusAfterOpen(titleRef, !isEdit && !params.id);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const errors = validateDeadline(draft);

  function patch(p: Partial<DeadlineDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  function goBack() {
    if (!isDirty) {
      goBackOr(router, '/home');
      return;
    }
    appAlert('Выйти без сохранения?', 'Изменения в дедлайне не сохранятся.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: () => goBackOr(router, '/home') },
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
    goBackOr(router, '/home');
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
          goBackOr(router, '/home');
        },
      },
    ]);
  }

  if (params.id && !existing) {
    return (
      <ThemedView type="background" style={styles.container}>
        <FormSheetHeader title="Дедлайн" cancelLabel="Закрыть" onCancel={() => goBackOr(router, '/home')} />
        <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.content}>
          <ThemedText>Этот дедлайн уже удалён.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];

  return (
    <ThemedView type="background" style={styles.container}>
      {/* С несохранёнными изменениями свайп вниз не закрывает окно — только «Отмена». */}
      <Stack.Screen options={{ gestureEnabled: !isDirty }} />
      <FormSheetHeader title={isEdit ? 'Изменить дедлайн' : 'Новый дедлайн'} onCancel={goBack} onSave={save} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <Field label="Название *" error={showErrors ? errors.title : undefined}>
          <TextInput
            ref={titleRef}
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

        <SubjectField value={draft.subject} onChange={(subject) => patch({ subject })} />

        <PressableScale accessibilityRole="button" onPress={save} style={[styles.saveButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={styles.saveButtonText}>
            Сохранить
          </ThemedText>
        </PressableScale>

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
  // Место под дату занято заранее: системный выбор даты на iPhone узнаёт свой размер
  // только после показа, и без minHeight строки ниже сдвигались.
  dateRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36 },
  saveButton: { paddingVertical: Spacing.three, borderRadius: 14, alignItems: 'center' },
  saveButtonText: { color: '#ffffff', fontSize: 16 },
  deleteButton: { paddingVertical: Spacing.three, alignItems: 'center' },
  pressed: { opacity: 0.6 },
});
