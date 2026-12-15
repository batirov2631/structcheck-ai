/**
 * «Главная» → сегмент «Неделя»: расписание пар по неделям (чётная / нечётная) — списками iOS.
 * Логика недель и пар — прежняя (src/schedule).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { useScheduleImport } from '@/components/schedule-import-menu';
import { LESSON_TYPE_COLORS } from '@/home/today-view';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatDayMonth, mondayOf, todayIso, WEEKDAY_FULL } from '@/schedule/dates';
import { formatTime, LESSON_TYPE_LABELS, lessonsForDay, WEEK_REPEAT_LABELS, type Lesson } from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { weekInfo } from '@/schedule/week';
import { useSettings } from '@/settings/settings-context';

export function WeekView() {
  const theme = useTheme();
  const { settings } = useSettings();
  const { lessons } = useLessons();
  const scheduleImport = useScheduleImport();

  const today = todayIso();
  // 0 — текущая неделя, −1 — прошлая, +1 — следующая.
  const [weekOffset, setWeekOffset] = useState(0);
  const shownMonday = addDays(mondayOf(today), weekOffset * 7);
  const week = weekInfo(settings.semesterStart, shownMonday, settings.paritySwapped);

  return (
    <>
      {/* Переключатель недели */}
      <View style={[styles.weekCard, { backgroundColor: theme.backgroundElement }]}>
        <ArrowButton icon="chevron-back" label="Прошлая неделя" onPress={() => setWeekOffset((o) => o - 1)} />
        <View style={styles.weekCenter} accessibilityLabel={`${week.headline}, ${week.rangeLabel}`}>
          <ThemedText style={styles.weekHeadline} numberOfLines={1} adjustsFontSizeToFit>
            {week.headline}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.weekRange}>
            {week.rangeLabel}
          </ThemedText>
          {/* «Сегодня» видна всегда (место не прыгает), на текущей неделе — неактивна. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Вернуться к текущей неделе"
            disabled={weekOffset === 0}
            hitSlop={8}
            onPress={() => setWeekOffset(0)}>
            <ThemedText style={[styles.todayLink, { color: weekOffset === 0 ? theme.textSecondary : theme.tint }]}>
              Сегодня
            </ThemedText>
          </Pressable>
        </View>
        <ArrowButton icon="chevron-forward" label="Следующая неделя" onPress={() => setWeekOffset((o) => o + 1)} />
      </View>

      <ListSection description="Лекции — синим, практика — оранжевым, лабы — зелёным" footer={lessons.length === 0 ? 'Расписание пустое. Добавьте пару — или «+» у нужного дня.' : undefined}>
        <ListRow key="add" action icon="add-circle-outline" title="Добавить пару" onPress={() => router.push('/lesson-edit')} />
        {scheduleImport.row}
      </ListSection>
      {scheduleImport.sheet}

      {/* Дни выбранной недели */}
      {WEEKDAY_FULL.map((dayName, weekday) => {
        const date = addDays(week.monday, weekday);
        const isToday = date === today;
        const dayLessons = lessonsForDay(lessons, weekday, week.parity);
        // Пустые выходные не показываем, чтобы не загромождать экран.
        if (weekday >= 5 && dayLessons.length === 0 && !isToday) return null;

        const addForDay = (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Добавить пару: ${dayName}`}
            hitSlop={10}
            onPress={() => router.push({ pathname: '/lesson-edit', params: { weekday: String(weekday) } })}>
            <Ionicons name="add" size={22} color={theme.tint} />
          </Pressable>
        );

        return (
          <ListSection
            key={date}
            header={`${dayName}, ${formatDayMonth(date)}${isToday ? ' · сегодня' : ''}`}
            headerAction={addForDay}>
            {dayLessons.length === 0 ? (
              <View key="none" style={styles.none}>
                <ThemedText themeColor="textSecondary">Нет пар</ThemedText>
              </View>
            ) : (
              dayLessons.map((l) => <LessonRow key={l.id} lesson={l} highlight={isToday} />)
            )}
          </ListSection>
        );
      })}
    </>
  );
}

function LessonRow({ lesson, highlight }: { lesson: Lesson; highlight: boolean }) {
  const theme = useTheme();
  const details = [LESSON_TYPE_LABELS[lesson.type], lesson.room && `ауд. ${lesson.room}`, lesson.teacher]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/lesson-edit', params: { id: lesson.id } })}
      style={({ pressed }) => [styles.lesson, pressed && { backgroundColor: theme.backgroundSelected }]}>
      <View style={styles.time}>
        <ThemedText style={styles.timeStart}>{formatTime(lesson.startMin)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.timeEnd}>
          {formatTime(lesson.endMin)}
        </ThemedText>
      </View>
      <View style={[styles.bar, highlight && styles.barToday, { backgroundColor: LESSON_TYPE_COLORS[lesson.type] }]} />
      <View style={styles.flex}>
        <ThemedText style={styles.subject}>{lesson.subject}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.details}>
          {[details, lesson.repeat !== 'every' ? WEEK_REPEAT_LABELS[lesson.repeat].toLowerCase() : '']
            .filter(Boolean)
            .join(' · ')}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} style={styles.chevron} />
    </Pressable>
  );
}

function ArrowButton({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, { backgroundColor: theme.fill }, pressed && styles.pressed]}>
      <Ionicons name={icon} size={20} color={theme.tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  weekCard: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: Radius.md },
  weekCenter: { flex: 1, alignItems: 'center' },
  weekHeadline: { fontSize: 17, lineHeight: 22, fontWeight: '600', textAlign: 'center' },
  weekRange: { fontSize: 13, lineHeight: 18 },
  todayLink: { fontSize: 15, lineHeight: 22, fontWeight: '500', marginTop: 2 },
  arrow: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  none: { paddingHorizontal: 16, paddingVertical: 11 },
  lesson: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  time: { width: 46, alignSelf: 'flex-start' },
  timeStart: { fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  timeEnd: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  barToday: { width: 6, borderRadius: 3 },
  subject: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  details: { fontSize: 13, lineHeight: 18 },
  chevron: { marginRight: -4 },
});
