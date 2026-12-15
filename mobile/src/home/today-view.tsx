/**
 * «Главная» → сегмент «Сегодня»: пары на сегодня, дела и дедлайны — сгруппированными списками iOS.
 * Логика (статусы пар, дедлайны, дела) — прежняя, из src/today и src/schedule.
 * Дел на сегодня нет — блока «Дела на сегодня» нет, внизу одна строка «Добавить дело» (2026-12-16).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { AnimatedCheck } from '@/components/motion';
import { SubjectSheet } from '@/components/subject-picker';
import { ThemedText } from '@/components/themed-text';
import { SYSTEM_FONT, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween, dateToIso, formatDate, weekdayIndex } from '@/schedule/dates';
import { formatTime, LESSON_TYPE_LABELS, lessonsForDay, type Lesson, type LessonType } from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { weekInfo } from '@/schedule/week';
import { useSettings } from '@/settings/settings-context';
import { groupDeadlines, todosBlockVisible, todosForDate, type Deadline } from '@/today/tasks';
import { useTasks } from '@/today/tasks-context';
import { daysLeftLabel, lessonStatuses, minutesOfDay, minutesUntilLabel, type LessonStatus } from '@/today/today';

/** Цвет полоски пары по типу: лекция — синий, практика — оранжевый, лаборатория — зелёный. */
export const LESSON_TYPE_COLORS: Record<LessonType, string> = {
  lecture: TileColors.blue,
  practice: TileColors.orange,
  lab: TileColors.green,
};

export function TodayView({ onOpenWeek }: { onOpenWeek: () => void }) {
  const now = useNow();
  const today = dateToIso(now);
  const nowMin = minutesOfDay(now);
  const weekday = weekdayIndex(today);

  const { settings } = useSettings();
  const { lessons } = useLessons();
  const week = weekInfo(settings.semesterStart, today, settings.paritySwapped);
  const dayLessons = lessonsForDay(lessons, weekday, week.parity);
  const statuses = lessonStatuses(dayLessons, nowMin);
  const allPast = dayLessons.length > 0 && statuses.every((s) => s === 'past');
  const { todos } = useTasks();
  const hasTodos = todosBlockVisible(todos, today);

  return (
    <>
      <ListSection
        header={`Пары · ${week.headline}`}
        description="Лекции — синим, практика — оранжевым, лабы — зелёным"
        footer={allPast ? 'Пары на сегодня закончились.' : undefined}>
        {dayLessons.length === 0 ? (
          <ListRow
            key="empty"
            icon="calendar"
            color={TileColors.blue}
            title="Пар сегодня нет"
            subtitle="Расписание — во вкладке «Неделя»"
            onPress={onOpenWeek}
          />
        ) : (
          dayLessons.map((l, i) => <LessonRow key={l.id} lesson={l} status={statuses[i]} nowMin={nowMin} />)
        )}
      </ListSection>

      {hasTodos && <TodosSection today={today} />}
      <DeadlinesSection today={today} />
      {!hasTodos && <AddTodoBottom today={today} />}
    </>
  );
}

function LessonRow({ lesson, status, nowMin }: { lesson: Lesson; status: LessonStatus; nowMin: number }) {
  const theme = useTheme();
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
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/lesson-edit', params: { id: lesson.id } })}
      style={({ pressed }) => [styles.lesson, status === 'past' && styles.past, pressed && { backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.time}>
        <ThemedText style={styles.timeStart}>{formatTime(lesson.startMin)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.timeEnd}>
          {formatTime(lesson.endMin)}
        </ThemedText>
      </View>
      <View style={[styles.bar, status === 'current' && styles.barNow, { backgroundColor: LESSON_TYPE_COLORS[lesson.type] }]} />
      <View style={styles.flex}>
        <ThemedText style={styles.subject}>{lesson.subject}</ThemedText>
        {details !== '' && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.details}>
            {details}
          </ThemedText>
        )}
        {badge && <ThemedText style={[styles.badge, { color: theme.accentText }]}>{badge}</ThemedText>}
      </View>
    </Pressable>
  );
}

function TodosSection({ today }: { today: string }) {
  const theme = useTheme();
  const { todos, toggleTodo, removeTodo } = useTasks();
  const list = todosForDate(todos, today);

  return (
    <ListSection header="Дела на сегодня" description="Отметьте сделанное галочкой">
      {list.map((t) => (
        <View key={t.id} style={styles.row}>
          <CheckButton checked={t.done} label={t.title} onPress={() => toggleTodo(t.id)} />
          <View style={styles.flex}>
            <ThemedText style={[styles.rowTitle, t.done && styles.doneText]} themeColor={t.done ? 'textSecondary' : 'text'}>
              {t.title}
            </ThemedText>
            {t.subject ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.details}>
                {t.subject}
              </ThemedText>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Удалить: ${t.title}`} hitSlop={10} onPress={() => removeTodo(t.id)}>
            <Ionicons name="trash-outline" size={20} color={theme.textSecondary} />
          </Pressable>
        </View>
      ))}
      <NewTodoInput key="add" today={today} />
    </ListSection>
  );
}

/** Дел на сегодня нет: внизу экрана одна строка «Добавить дело»; нажали — на её месте поле ввода. */
function AddTodoBottom({ today }: { today: string }) {
  const [editing, setEditing] = useState(false);
  return (
    <ListSection>
      {editing ? (
        <NewTodoInput key="input" today={today} autoFocus onBlurEmpty={() => setEditing(false)} />
      ) : (
        <ListRow key="add" action icon="add-circle-outline" title="Добавить дело" onPress={() => setEditing(true)} />
      )}
    </ListSection>
  );
}

/** Строка ввода нового дела на сегодня (в блоке «Дела на сегодня» и в строке «Добавить дело»). */
function NewTodoInput({ today, autoFocus, onBlurEmpty }: { today: string; autoFocus?: boolean; onBlurEmpty?: () => void }) {
  const theme = useTheme();
  const { addTodo } = useTasks();
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [picking, setPicking] = useState(false);

  function add() {
    if (text.trim() !== '') haptic.success();
    addTodo(text, today, subject);
    setText('');
    setSubject('');
  }

  return (
    <View>
      <View style={styles.row}>
        <Ionicons name="add-circle-outline" size={26} color={theme.tint} />
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          onBlur={() => {
            if (text.trim() === '' && !picking) onBlurEmpty?.();
          }}
          autoFocus={autoFocus}
          submitBehavior="submit"
          placeholder="Новое дело"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="done"
          accessibilityLabel="Новое дело"
        />
        {text.trim() !== '' && (
          <Pressable accessibilityRole="button" onPress={add} hitSlop={8}>
            <ThemedText style={[styles.addText, { color: theme.tint }]}>Добавить</ThemedText>
          </Pressable>
        )}
      </View>
      {/* Предмет дела — пока набирается текст (окно выбора как в дедлайнах) */}
      {text.trim() !== '' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Предмет дела: ${subject || 'не выбран'}`}
          onPress={() => setPicking(true)}
          style={styles.subjectLine}>
          <ThemedText type="small" themeColor="textSecondary">
            Предмет:
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.tint }} numberOfLines={1}>
            {subject || 'Не выбран'}
          </ThemedText>
          <Ionicons name="chevron-forward" size={14} color={theme.tint} />
        </Pressable>
      )}
      <SubjectSheet visible={picking} value={subject} onChange={setSubject} onClose={() => setPicking(false)} />
    </View>
  );
}

function DeadlinesSection({ today }: { today: string }) {
  const theme = useTheme();
  const { deadlines } = useTasks();
  const [showDone, setShowDone] = useState(false);
  const groups = groupDeadlines(deadlines, today);

  const addButton = (
    <Pressable accessibilityRole="button" accessibilityLabel="Добавить дедлайн" hitSlop={10} onPress={() => router.push('/deadline-edit')}>
      <Ionicons name="add" size={24} color={theme.tint} />
    </Pressable>
  );

  const rows = [
    ...groups.overdue.map((d) => <DeadlineRow key={d.id} deadline={d} today={today} />),
    ...groups.upcoming.map((d) => <DeadlineRow key={d.id} deadline={d} today={today} />),
    ...(showDone ? groups.done.map((d) => <DeadlineRow key={d.id} deadline={d} today={today} />) : []),
  ];

  return (
    <ListSection header="Дедлайны" headerAction={addButton} description="Курсовые и сдачи — по сроку">
      {deadlines.length === 0 && (
        <ListRow key="empty" icon="flag" color={TileColors.red} title="Дедлайнов нет" subtitle="Добавьте кнопкой «+» справа" />
      )}
      {rows}
      {groups.done.length > 0 && (
        <ListRow
          key="toggle-done"
          action
          title={showDone ? 'Скрыть сданные' : `Показать сданные (${groups.done.length})`}
          onPress={() => setShowDone((v) => !v)}
        />
      )}
    </ListSection>
  );
}

function DeadlineRow({ deadline, today }: { deadline: Deadline; today: string }) {
  const theme = useTheme();
  const { toggleDeadline } = useTasks();
  const daysLeft = daysBetween(today, deadline.date);
  const isOverdue = !deadline.done && daysLeft < 0;
  const when = deadline.done ? 'сдано' : daysLeftLabel(daysLeft);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/deadline-edit', params: { id: deadline.id } })}
      style={({ pressed }) => [styles.row, deadline.done && styles.past, pressed && { backgroundColor: theme.backgroundSelected }]}>
      <CheckButton checked={deadline.done} label={deadline.title} onPress={() => toggleDeadline(deadline.id)} />
      <View style={styles.flex}>
        <ThemedText style={[styles.rowTitle, deadline.done && styles.doneText]}>{deadline.title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.details}>
          {[deadline.subject, formatDate(deadline.date)].filter(Boolean).join(' · ')}
        </ThemedText>
      </View>
      <ThemedText
        style={[styles.when, { color: isOverdue ? theme.danger : daysLeft <= 1 && !deadline.done ? theme.accentText : theme.textSecondary }]}>
        {when}
      </ThemedText>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
    </Pressable>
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
      <AnimatedCheck checked={checked} checkedColor={theme.tint} uncheckedColor={theme.separator} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lesson: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  time: { width: 46 },
  timeStart: { fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  timeEnd: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  bar: { width: 4, borderRadius: 2 },
  barNow: { width: 6, borderRadius: 3 },
  subject: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  details: { fontSize: 13, lineHeight: 18 },
  badge: { fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 2 },
  past: { opacity: 0.45 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 44, paddingVertical: 10 },
  rowTitle: { fontSize: 17, lineHeight: 22 },
  doneText: { textDecorationLine: 'line-through' },
  input: { flex: 1, fontSize: 17, paddingVertical: 4, fontFamily: SYSTEM_FONT },
  addText: { fontSize: 17, fontWeight: '600' },
  subjectLine: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 54, paddingRight: 16, paddingBottom: 10, marginTop: -4 },
  when: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
});
