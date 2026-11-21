import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassFab } from '@/components/glass-fab';
import { EmptyState } from '@/components/illustrations';
import { FadeInItem, PressableScale } from '@/components/motion';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatDayMonth, mondayOf, todayIso, WEEKDAY_FULL } from '@/schedule/dates';
import {
  formatTime,
  LESSON_TYPE_LABELS,
  lessonsForDay,
  WEEK_REPEAT_LABELS,
  type Lesson,
} from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { PARITY_LABELS, weekInfo } from '@/schedule/week';
import { useSettings } from '@/settings/settings-context';

export default function ScheduleScreen() {
  const theme = useTheme();
  const { settings, updateSettings } = useSettings();
  const { lessons } = useLessons();

  const today = todayIso();
  // 0 — текущая неделя, −1 — прошлая, +1 — следующая.
  const [weekOffset, setWeekOffset] = useState(0);
  const shownMonday = addDays(mondayOf(today), weekOffset * 7);
  const week = weekInfo(settings.semesterStart, shownMonday, settings.paritySwapped);

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll withFab contentContainerStyle={styles.content}>
        {/* Плашка недели */}
        <ThemedView type="backgroundElement" style={styles.weekCard}>
          <View style={styles.weekRow}>
            <ArrowButton
              icon="chevron-back"
              label="Прошлая неделя"
              onPress={() => setWeekOffset((o) => o - 1)}
            />
            <View style={styles.weekCenter}>
              <ThemedText type="smallBold" style={styles.weekTitle}>
                {week.title}
              </ThemedText>
              <ThemedText type="small" style={{ color: theme.tint }}>
                {PARITY_LABELS[week.parity]} неделя
              </ThemedText>
            </View>
            <ArrowButton
              icon="chevron-forward"
              label="Следующая неделя"
              onPress={() => setWeekOffset((o) => o + 1)}
            />
          </View>

          <View style={styles.weekActions}>
            {weekOffset !== 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setWeekOffset(0)}
                style={({ pressed }) => [
                  styles.todayButton,
                  { backgroundColor: theme.primary },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="smallBold" style={styles.todayButtonText}>
                  Сегодня
                </ThemedText>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => updateSettings({ paritySwapped: !settings.paritySwapped })}
              hitSlop={8}>
              <ThemedText type="small" style={{ color: theme.tint }}>
                Не совпадает? Поменять чётность
              </ThemedText>
            </Pressable>
          </View>
        </ThemedView>

        {lessons.length === 0 && (
          <EmptyState
            art="lessons"
            title="Расписание пустое"
            text="Добавьте пару кнопкой «＋ Пара» внизу или «+» у нужного дня."
          />
        )}

        {/* Дни выбранной недели */}
        {WEEKDAY_FULL.map((dayName, weekday) => {
          const date = addDays(week.monday, weekday);
          const isToday = date === today;
          const dayLessons = lessonsForDay(lessons, weekday, week.parity);
          // Пустые выходные не показываем, чтобы не загромождать экран.
          if (weekday >= 5 && dayLessons.length === 0 && !isToday) return null;

          // key — дата: при переходе на другую неделю дни плавно появляются заново.
          return (
            <FadeInItem
              key={date}
              index={weekday}
              style={[
                styles.day,
                isToday && { borderColor: theme.tint, borderWidth: 2, borderRadius: 16 },
              ]}>
              <View style={styles.dayHeader}>
                <ThemedText type="smallBold" style={styles.dayTitle}>
                  {dayName}, {formatDayMonth(date)}
                </ThemedText>
                {isToday && (
                  <View style={[styles.todayBadge, { backgroundColor: theme.primary }]}>
                    <ThemedText type="small" style={styles.todayBadgeText}>
                      Сегодня
                    </ThemedText>
                  </View>
                )}
                <View style={styles.flex} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Добавить пару: ${dayName}`}
                  hitSlop={10}
                  onPress={() =>
                    router.push({ pathname: '/lesson-edit', params: { weekday: String(weekday) } })
                  }>
                  <Ionicons name="add-circle-outline" size={24} color={theme.tint} />
                </Pressable>
              </View>

              {dayLessons.length === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  Нет пар
                </ThemedText>
              ) : (
                dayLessons.map((l) => <LessonCard key={l.id} lesson={l} />)
              )}
            </FadeInItem>
          );
        })}
      </TabScreenScroll>
      <GlassFab label="Пара" accessibilityLabel="Добавить пару" onPress={() => router.push('/lesson-edit')} />
    </ThemedView>
  );
}

function LessonCard({ lesson }: { lesson: Lesson }) {
  const details = [LESSON_TYPE_LABELS[lesson.type], lesson.room && `ауд. ${lesson.room}`, lesson.teacher]
    .filter(Boolean)
    .join(' · ');

  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/lesson-edit', params: { id: lesson.id } })}>
      <ThemedView type="backgroundElement" style={styles.lesson}>
        <ThemedText type="small" themeColor="textSecondary">
          {formatTime(lesson.startMin)}–{formatTime(lesson.endMin)}
          {lesson.repeat !== 'every' ? ` · ${WEEK_REPEAT_LABELS[lesson.repeat].toLowerCase()}` : ''}
        </ThemedText>
        <ThemedText type="smallBold" style={styles.lessonSubject}>
          {lesson.subject}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {details}
        </ThemedText>
      </ThemedView>
    </PressableScale>
  );
}

function ArrowButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        { backgroundColor: theme.backgroundSelected },
        pressed && styles.pressed,
      ]}>
      <Ionicons name={icon} size={22} color={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three },
  weekCard: { padding: Spacing.three, borderRadius: 16, gap: Spacing.two },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  weekCenter: { flex: 1, alignItems: 'center' },
  weekTitle: { textAlign: 'center' },
  weekActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayButton: { paddingVertical: Spacing.one + 2, paddingHorizontal: Spacing.three, borderRadius: 999 },
  todayButtonText: { color: '#ffffff' },
  emptyHint: { textAlign: 'center' },
  day: { gap: Spacing.two, padding: Spacing.two },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dayTitle: { fontSize: 16 },
  todayBadge: { paddingHorizontal: Spacing.two, borderRadius: 999 },
  todayBadgeText: { color: '#ffffff' },
  flex: { flex: 1 },
  lesson: { padding: Spacing.three, borderRadius: 12, gap: 2 },
  lessonSubject: { fontSize: 16 },
  pressed: { opacity: 0.6 },
});
