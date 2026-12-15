import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { DateTimeField, dateToMinutes, minutesToDate } from '@/components/date-time-field';
import { HeaderBackButton } from '@/components/header-back-button';
import { SubjectField } from '@/components/subject-picker';
import { haptic } from '@/hooks/haptics';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { WEEKDAY_SHORT } from '@/schedule/dates';
import {
  formatTime,
  hasErrors,
  LESSON_TYPE_LABELS,
  validateLesson,
  WEEK_REPEAT_LABELS,
  type LessonDraft,
  type LessonType,
  type WeekRepeat,
} from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
const DAY_OPTIONS = WEEKDAY_SHORT.map((label, value) => ({ value, label }));
const TYPE_OPTIONS = (Object.keys(LESSON_TYPE_LABELS) as LessonType[]).map((value) => ({
  value,
  label: LESSON_TYPE_LABELS[value],
}));
const REPEAT_OPTIONS = (Object.keys(WEEK_REPEAT_LABELS) as WeekRepeat[]).map((value) => ({
  value,
  label: WEEK_REPEAT_LABELS[value],
}));

function emptyDraft(weekday: number): LessonDraft {
  return {
    weekday,
    startMin: 8 * 60 + 30,
    endMin: 9 * 60 + 50,
    subject: '',
    room: '',
    teacher: '',
    type: 'lecture',
    repeat: 'every',
  };
}

/** Добавить пару (без id) или изменить существующую (?id=...). */
export default function LessonEditScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ id?: string; weekday?: string }>();
  const { lessons, addLesson, updateLesson, removeLesson } = useLessons();

  const existing = params.id ? lessons.find((l) => l.id === params.id) : undefined;
  const startWeekday = Math.min(6, Math.max(0, Number(params.weekday ?? 0) || 0));

  const [initial] = useState<LessonDraft>(() => {
    if (!existing) return emptyDraft(startWeekday);
    const { id: _id, ...rest } = existing;
    return rest;
  });
  const [draft, setDraft] = useState<LessonDraft>(initial);
  const [showErrors, setShowErrors] = useState(false);

  const isEdit = existing !== undefined;
  const isDirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const errors = validateLesson(draft);

  function patch(p: Partial<LessonDraft>) {
    setDraft((d) => ({ ...d, ...p }));
  }

  function goBack() {
    if (!isDirty) {
      goBackOr(router, { pathname: '/home', params: { view: 'week' } });
      return;
    }
    appAlert('Выйти без сохранения?', 'Изменения в паре не сохранятся.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: () => goBackOr(router, { pathname: '/home', params: { view: 'week' } }) },
    ]);
  }

  function save() {
    if (hasErrors(errors)) {
      haptic.error();
      setShowErrors(true);
      return;
    }
    if (existing) updateLesson(existing.id, draft);
    else addLesson(draft);
    haptic.success();
    goBackOr(router, { pathname: '/home', params: { view: 'week' } });
  }

  function askDelete() {
    if (!existing) return;
    appAlert('Удалить пару?', `«${existing.subject}» будет удалена из расписания.`, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          removeLesson(existing.id);
          goBackOr(router, { pathname: '/home', params: { view: 'week' } });
        },
      },
    ]);
  }

  // Открыли изменение пары, которой уже нет (например, удалили).
  if (params.id && !existing) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={{ title: 'Пара', headerLeft: () => <HeaderBackButton /> }} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Эта пара уже удалена.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: isEdit ? 'Изменить пару' : 'Новая пара',
          headerLeft: () => <HeaderBackButton onPress={goBack} />,
          headerRight: () => (
            <Pressable accessibilityRole="button" onPress={save} hitSlop={10}>
              <Text style={[styles.headerSave, { color: theme.tint }]}>Сохранить</Text>
            </Pressable>
          ),
          // С несохранёнными изменениями свайп от края не закрывает экран — только «Назад».
          gestureEnabled: !isDirty,
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <View style={styles.field}>
          <SubjectField
            label="Предмет *"
            value={draft.subject}
            onChange={(subject) => patch({ subject })}
            allowNone={false}
            invalid={showErrors && errors.subject !== undefined}
          />
          {showErrors && errors.subject && (
            <ThemedText type="small" style={{ color: theme.danger }}>
              {errors.subject}
            </ThemedText>
          )}
        </View>

        <Field label="День недели">
          <ChoiceChips options={DAY_OPTIONS} value={draft.weekday} onChange={(weekday) => patch({ weekday })} />
        </Field>

        <Field label="Время" error={showErrors ? errors.time : undefined}>
          <View style={styles.timeRow}>
            <ThemedText type="small" themeColor="textSecondary">
              Начало
            </ThemedText>
            <DateTimeField
              mode="time"
              value={minutesToDate(draft.startMin)}
              displayValue={formatTime(draft.startMin)}
              onChange={(d) => patch({ startMin: dateToMinutes(d) })}
              accessibilityLabel="Начало пары"
            />
            <ThemedText type="small" themeColor="textSecondary">
              Конец
            </ThemedText>
            <DateTimeField
              mode="time"
              value={minutesToDate(draft.endMin)}
              displayValue={formatTime(draft.endMin)}
              onChange={(d) => patch({ endMin: dateToMinutes(d) })}
              accessibilityLabel="Конец пары"
            />
          </View>
        </Field>

        <Field label="Тип">
          <ChoiceChips options={TYPE_OPTIONS} value={draft.type} onChange={(type) => patch({ type })} />
        </Field>

        <Field label="Повтор">
          <ChoiceChips
            options={REPEAT_OPTIONS}
            value={draft.repeat}
            onChange={(repeat) => patch({ repeat })}
          />
        </Field>

        <Field label="Аудитория">
          <TextInput
            style={inputStyle}
            value={draft.room}
            onChangeText={(room) => patch({ room })}
            placeholder="Например, 301"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="done"
          />
        </Field>

        <Field label="Преподаватель">
          <TextInput
            style={inputStyle}
            value={draft.teacher}
            onChangeText={(teacher) => patch({ teacher })}
            placeholder="Фамилия И. О."
            placeholderTextColor={theme.textSecondary}
            returnKeyType="done"
          />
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
              Удалить пару
            </ThemedText>
          </Pressable>
        )}
      </ScrollView>
    </ThemedView>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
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
  timeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
  headerSave: { fontSize: 17, fontWeight: '600' },
  saveButton: { paddingVertical: Spacing.three, borderRadius: 14, alignItems: 'center' },
  saveButtonText: { color: '#ffffff', fontSize: 16 },
  deleteButton: { paddingVertical: Spacing.three, alignItems: 'center' },
  pressed: { opacity: 0.6 },
});
