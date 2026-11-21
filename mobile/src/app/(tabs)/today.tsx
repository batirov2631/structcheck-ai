import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ProfileBadge } from '@/components/profile-badge';
import { GlassFab } from '@/components/glass-fab';
import { haptic } from '@/hooks/haptics';
import { EmptyState } from '@/components/illustrations';
import { AnimatedCheck, FadeInItem, PressableScale } from '@/components/motion';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, dateToIso, formatDate, WEEKDAY_FULL, weekdayIndex } from '@/schedule/dates';
import { formatTime, LESSON_TYPE_LABELS, lessonsForDay, type Lesson } from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { PARITY_LABELS, weekInfo } from '@/schedule/week';
import { useSettings } from '@/settings/settings-context';
import { groupDeadlines, todosForDate, type Deadline } from '@/today/tasks';
import { useTasks } from '@/today/tasks-context';
import {
  daysLeftLabel,
  formatDayMonthLong,
  lessonStatuses,
  minutesOfDay,
  minutesUntilLabel,
  type LessonStatus,
} from '@/today/today';

export default function TodayScreen() {
  const now = useNow();
  const today = dateToIso(now);
  const nowMin = minutesOfDay(now);
  const weekday = weekdayIndex(today);

  const { settings } = useSettings();
  const { lessons } = useLessons();
  const week = weekInfo(settings.semesterStart, today, settings.paritySwapped);
  const dayLessons = lessonsForDay(lessons, weekday, week.parity);
  const statuses = lessonStatuses(dayLessons, nowMin);

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll
        withFab
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <ProfileBadge />
          <ThemedText type="smallBold" style={styles.date}>
            {WEEKDAY_FULL[weekday]}, {formatDayMonthLong(today)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {week.number >= 1 ? `Неделя № ${week.number}` : 'До начала семестра'} ·{' '}
            {PARITY_LABELS[week.parity]}
          </ThemedText>
        </View>

        {/* Пары */}
        <Section title="Пары">
          {dayLessons.length === 0 ? (
            <Pressable accessibilityRole="button" onPress={() => router.navigate('/schedule')}>
              <EmptyState
                art="lessons"
                compact
                title="Пар сегодня нет"
                text="Расписание можно заполнить во вкладке «Расписание»."
              />
            </Pressable>
          ) : (
            <>
              {dayLessons.map((l, i) => (
                <FadeInItem key={l.id} index={i}>
                  <LessonRow lesson={l} status={statuses[i]} nowMin={nowMin} />
                </FadeInItem>
              ))}
              {statuses.every((s) => s === 'past') && (
                <ThemedText type="small" themeColor="textSecondary">
                  Пары на сегодня закончились.
                </ThemedText>
              )}
            </>
          )}
        </Section>

        <TodosSection today={today} />
        <DeadlinesSection today={today} />
      </TabScreenScroll>
      <GlassFab
        label="Дедлайн"
        accessibilityLabel="Добавить дедлайн"
        onPress={() => router.push('/deadline-edit')}
      />
    </ThemedView>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          {title}
        </ThemedText>
        {action}
      </View>
      {children}
    </View>
  );
}

function LessonRow({ lesson, status, nowMin }: { lesson: Lesson; status: LessonStatus; nowMin: number }) {
  const theme = useTheme();
  const highlighted = status === 'current' || status === 'next';
  const badge =
    status === 'current'
      ? `Сейчас · до ${formatTime(lesson.endMin)}`
      : status === 'next'
        ? `Следующая · ${minutesUntilLabel(lesson.startMin - nowMin)}`
        : null;
  const details = [LESSON_TYPE_LABELS[lesson.type], lesson.room && `ауд. ${lesson.room}`, lesson.teacher]
    .filter(Boolean)
    .join(' · ');

  return (
    <ThemedView
      type="backgroundElement"
      style={[
        styles.card,
        highlighted && { borderColor: theme.tint, borderWidth: 2 },
        status === 'past' && styles.past,
      ]}>
      {badge && (
        <ThemedText type="smallBold" style={{ color: theme.tint }}>
          {badge}
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {formatTime(lesson.startMin)}–{formatTime(lesson.endMin)}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.lessonSubject}>
        {lesson.subject}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {details}
      </ThemedText>
    </ThemedView>
  );
}

function TodosSection({ today }: { today: string }) {
  const theme = useTheme();
  const { todos, addTodo, toggleTodo, removeTodo } = useTasks();
  const [text, setText] = useState('');
  const list = todosForDate(todos, today);

  function add() {
    if (text.trim() !== '') haptic.success();
    addTodo(text, today);
    setText('');
  }

  return (
    <Section title="Дела на сегодня">
      {list.length === 0 && (
        <ThemedText type="small" themeColor="textSecondary">
          Пока ничего. Добавьте первое дело ниже.
        </ThemedText>
      )}
      {/* Выполненное дело плавно уезжает вниз, удалённое — гаснет (FadeInItem: layout/exiting). */}
      {list.map((t, i) => (
        <FadeInItem key={t.id} index={i}>
          <ThemedView type="backgroundElement" style={styles.row}>
            <CheckButton checked={t.done} label={t.title} onPress={() => toggleTodo(t.id)} />
            <ThemedText
              style={[styles.rowText, t.done && styles.doneText]}
              themeColor={t.done ? 'textSecondary' : 'text'}>
              {t.title}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Удалить: ${t.title}`}
              hitSlop={10}
              onPress={() => removeTodo(t.id)}>
              <Ionicons name="trash-outline" size={20} color={theme.textSecondary} />
            </Pressable>
          </ThemedView>
        </FadeInItem>
      ))}

      <View style={styles.addRow}>
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          submitBehavior="submit"
          placeholder="Новое дело"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="done"
        />
        <PressableScale
          accessibilityRole="button"
          onPress={add}
          disabled={text.trim() === ''}
          style={[styles.addButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={styles.addButtonText}>
            Добавить
          </ThemedText>
        </PressableScale>
      </View>
    </Section>
  );
}

function DeadlinesSection({ today }: { today: string }) {
  const theme = useTheme();
  const { deadlines } = useTasks();
  const [showDone, setShowDone] = useState(false);
  const groups = groupDeadlines(deadlines, today);

  const addButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Добавить дедлайн"
      hitSlop={10}
      onPress={() => router.push('/deadline-edit')}>
      <Ionicons name="add-circle-outline" size={26} color={theme.tint} />
    </Pressable>
  );

  return (
    <Section title="Дедлайны" action={addButton}>
      {deadlines.length === 0 && (
        <EmptyState
          art="deadlines"
          compact
          title="Дедлайнов нет"
          text="Добавьте кнопкой «＋ Дедлайн» внизу или «+» справа."
        />
      )}

      {groups.overdue.length > 0 && (
        <>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            Просрочено
          </ThemedText>
          {groups.overdue.map((d, i) => (
            <FadeInItem key={d.id} index={i}>
              <DeadlineRow deadline={d} today={today} />
            </FadeInItem>
          ))}
        </>
      )}

      {groups.upcoming.length > 0 && (
        <>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Ближайшие
          </ThemedText>
          {groups.upcoming.map((d, i) => (
            <FadeInItem key={d.id} index={i}>
              <DeadlineRow deadline={d} today={today} />
            </FadeInItem>
          ))}
        </>
      )}

      {groups.done.length > 0 && (
        <>
          <Pressable accessibilityRole="button" onPress={() => setShowDone((v) => !v)} hitSlop={8}>
            <ThemedText type="small" style={{ color: theme.tint }}>
              {showDone ? 'Скрыть сданные' : `Сдано (${groups.done.length}) — показать`}
            </ThemedText>
          </Pressable>
          {showDone &&
            groups.done.map((d, i) => (
              <FadeInItem key={d.id} index={i}>
                <DeadlineRow deadline={d} today={today} />
              </FadeInItem>
            ))}
        </>
      )}
    </Section>
  );
}

function DeadlineRow({ deadline, today }: { deadline: Deadline; today: string }) {
  const theme = useTheme();
  const { toggleDeadline } = useTasks();
  const daysLeft = daysBetween(today, deadline.date);
  const isOverdue = !deadline.done && daysLeft < 0;
  const when = deadline.done ? 'сдано' : daysLeftLabel(daysLeft);

  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/deadline-edit', params: { id: deadline.id } })}>
      <ThemedView type="backgroundElement" style={[styles.row, deadline.done && styles.past]}>
        <CheckButton
          checked={deadline.done}
          label={deadline.title}
          onPress={() => toggleDeadline(deadline.id)}
        />
        <View style={styles.rowText}>
          <ThemedText type="smallBold" style={deadline.done && styles.doneText}>
            {deadline.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[deadline.subject, formatDate(deadline.date)].filter(Boolean).join(' · ')}
          </ThemedText>
          <ThemedText
            type="small"
            style={{ color: isOverdue ? theme.danger : daysLeft <= 1 ? theme.tint : theme.textSecondary }}>
            {when}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </ThemedView>
    </PressableScale>
  );
}

function CheckButton({ checked, label, onPress }: { checked: boolean; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      hitSlop={10}
      onPress={() => {
        haptic.tick();
        onPress();
      }}>
      <AnimatedCheck checked={checked} checkedColor={theme.tint} uncheckedColor={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four },
  header: { gap: Spacing.one },
  date: { fontSize: 24, lineHeight: 32 },
  section: { gap: Spacing.two },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 18, lineHeight: 24 },
  card: { padding: Spacing.three, borderRadius: 12, gap: 2 },
  past: { opacity: 0.5 },
  lessonSubject: { fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
  },
  rowText: { flex: 1 },
  doneText: { textDecorationLine: 'line-through' },
  addRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  addButton: { paddingVertical: Spacing.three, paddingHorizontal: Spacing.three, borderRadius: 10 },
  addButtonText: { color: '#ffffff' },
  pressed: { opacity: 0.5 },
});
