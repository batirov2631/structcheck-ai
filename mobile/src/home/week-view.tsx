/**
 * «Главная» → сегмент «Неделя»: полоска дней Пн–Сб (Вс — если в воскресенье есть пары), под ней — пары
 * выбранного дня. Точки под днём — число пар; свайп по списку — соседний день (2026-12-16).
 * Под полоской — даты недели со стрелками ‹ › (без слов про чётность). Пары другой недели (чётная / нечётная)
 * не показываются. Логика — src/schedule/day-strip.ts.
 * Анимации: синий овал скользит к выбранному дню; пары нового дня приезжают со стороны свайпа
 * (src/motion/timing.ts → dayEnterOffset). «Уменьшить движение» — сразу на месте.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { ListRow, ListSection } from '@/components/ios-list';
import { Reveal } from '@/components/reveal';
import { dayEnterOffset } from '@/motion/timing';
import { useScheduleImport } from '@/components/schedule-import-menu';
import { LESSON_TYPE_COLORS } from '@/home/today-view';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { addDays, formatDayMonth, mondayOf, todayIso, WEEKDAY_FULL, WEEKDAY_SHORT } from '@/schedule/dates';
import {
  dayDots,
  defaultWeekday,
  keepVisible,
  lessonCountsByDay,
  neighbourWeekday,
  stripWeekdays,
  weekdayForWeek,
  weekLineLabel,
} from '@/schedule/day-strip';
import { formatTime, LESSON_TYPE_LABELS, lessonsForDay, WEEK_REPEAT_LABELS, type Lesson } from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { weekInfo } from '@/schedule/week';
import { useSettings } from '@/settings/settings-context';

/** Свайп засчитывается от 50 px по горизонтали (и заметно больше, чем по вертикали — чтобы не мешать прокрутке). */
const SWIPE_MIN_DX = 50;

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

  const counts = lessonCountsByDay(lessons, week.parity);
  const days = stripWeekdays(counts);
  const [picked, setPicked] = useState(() => defaultWeekday(today));
  const selected = keepVisible(days, picked);
  const date = addDays(week.monday, selected);
  const isToday = date === today;
  const dayLessons = lessonsForDay(lessons, selected, week.parity);

  // Откуда приезжает список: день правее (или следующая неделя) — справа, левее — слева.
  const position = weekOffset * 7 + selected;
  const prevPosition = useRef<number | null>(null);
  const enterFrom = dayEnterOffset(prevPosition.current, position);
  const isFirstShow = prevPosition.current === null;
  useEffect(() => {
    prevPosition.current = position;
  }, [position]);

  // Овал дня: где стоят ячейки (для скольжения) и какой день уже «под овалом» (белые буквы).
  const reduced = useReducedMotion();
  const [cells, setCells] = useState<Record<number, { x: number; width: number }>>({});
  const [pillHeight, setPillHeight] = useState(0);
  const [inkDay, setInkDay] = useState(selected);
  useEffect(() => {
    if (reduced) {
      setInkDay(selected);
      return;
    }
    // Буквы белеют, когда овал уже почти доехал (иначе белое на белом).
    const t = setTimeout(() => setInkDay(selected), PILL_MS * 0.45);
    return () => clearTimeout(t);
  }, [selected, reduced]);
  const measured = cells[selected] !== undefined && pillHeight > 0;

  // Свайп: обработчик создаётся один раз, свежие дни и выбранный день — через ref.
  const latest = useRef({ days, selected });
  latest.current = { days, selected };
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < SWIPE_MIN_DX) return;
          const { days: d, selected: cur } = latest.current;
          const next = neighbourWeekday(d, cur, g.dx < 0 ? 1 : -1);
          if (next !== cur) {
            haptic.tick();
            setPicked(next);
          }
        },
        onPanResponderTerminationRequest: () => true,
      }),
    [],
  );

  // «Текущая / Следующая / Прошлая неделя · даты», дальше — только даты; чётность не пишем (решение автора 2026-12-16).
  const weekLine = weekLineLabel(weekOffset, week.rangeLabel);
  // Переход на неделю: на текущей — сегодняшний день, на других — понедельник.
  const goToWeek = (offset: number) => {
    setWeekOffset(offset);
    setPicked(weekdayForWeek(offset, today));
  };

  return (
    <>
      {/* Полоска дней */}
      <View style={[styles.strip, { backgroundColor: theme.backgroundElement }]} accessibilityRole="tablist">
        {measured && <DayPill cell={cells[selected]} height={pillHeight} color={theme.tint} />}
        {days.map((d) => {
          const active = d === selected;
          // До замера ячеек овал рисуется прямо в ячейке; после — общий овал скользит:
          // прежний день сразу теряет белые буквы, новый белеет, когда овал почти доехал.
          const inked = measured ? active && d === inkDay : active;
          const dayIsToday = addDays(week.monday, d) === today;
          const { dots, label } = dayDots(counts[d]);
          const ink = inked ? '#FFFFFF' : dayIsToday ? theme.tint : theme.text;
          const dotColor = inked ? '#FFFFFF' : theme.textSecondary;
          return (
            <Pressable
              key={d}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${WEEKDAY_FULL[d]}${dayIsToday ? ', сегодня' : ''}, пар: ${counts[d]}`}
              onPress={() => {
                if (!active) haptic.tick();
                setPicked(d);
              }}
              onLayout={(e) => {
                const { x, width } = e.nativeEvent.layout;
                setCells((c) => (c[d]?.x === x && c[d]?.width === width ? c : { ...c, [d]: { x, width } }));
              }}
              style={styles.dayCell}>
              <View
                onLayout={d === days[0] ? (e) => setPillHeight(e.nativeEvent.layout.height) : undefined}
                style={[styles.dayPill, active && !measured && { backgroundColor: theme.tint }]}>
                <ThemedText style={[styles.dayLetter, { color: ink }, (inked || dayIsToday) && styles.dayLetterStrong]}>
                  {WEEKDAY_SHORT[d]}
                </ThemedText>
                <View style={styles.dots}>
                  {label ? (
                    <ThemedText style={[styles.moreLabel, { color: dotColor }]}>{label}</ThemedText>
                  ) : (
                    Array.from({ length: dots }, (_, i) => <View key={i} style={[styles.dot, { backgroundColor: dotColor }]} />)
                  )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Переключение недель: «‹ Текущая неделя · 14–20 декабря ›» */}
      <View style={styles.weekLine}>
        <SmallArrow icon="chevron-back" label="Прошлая неделя" onPress={() => goToWeek(weekOffset - 1)} />
        <ThemedText type="small" themeColor="textSecondary" style={styles.weekLineText} numberOfLines={1} adjustsFontSizeToFit>
          {weekLine}
        </ThemedText>
        <SmallArrow icon="chevron-forward" label="Следующая неделя" onPress={() => goToWeek(weekOffset + 1)} />
      </View>
      {weekOffset !== 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="К текущей неделе"
          hitSlop={6}
          onPress={() => {
            haptic.tick();
            goToWeek(0);
          }}
          style={({ pressed }) => [styles.backPill, { backgroundColor: theme.fill }, pressed && styles.pressed]}>
          <Ionicons name="arrow-undo" size={13} color={theme.tint} />
          <ThemedText type="small" style={[styles.backPillText, { color: theme.tint }]}>
            К текущей неделе
          </ThemedText>
        </Pressable>
      )}

      {/* Пары выбранного дня; свайп влево/вправо — соседний день */}
      <View {...swipe.panHandlers}>
        <Reveal key={position} dx={enterFrom} dy={0} duration={isFirstShow ? 0 : 240}>
        {dayLessons.length === 0 ? (
          <View style={styles.dayBlock}>
            <DayHeader date={date} weekday={selected} isToday={isToday} />
            <View style={[styles.empty, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText themeColor="textSecondary" style={styles.emptyText}>
                Пар нет
              </ThemedText>
            </View>
          </View>
        ) : (
          <ListSection header={dayTitle(date, selected, isToday)} headerAction={<AddForDay weekday={selected} />}>
            {dayLessons.map((l) => (
              <LessonRow key={l.id} lesson={l} highlight={isToday} />
            ))}
          </ListSection>
        )}
        </Reveal>
      </View>

      <ListSection
        description="Лекции — синим, практика — оранжевым, лабы — зелёным"
        footer={lessons.length === 0 ? 'Расписание пустое. Добавьте пару или импортируйте его с фото.' : undefined}>
        <ListRow
          key="add"
          action
          icon="add-circle-outline"
          title="Добавить пару"
          onPress={() => router.push({ pathname: '/lesson-edit', params: { weekday: String(selected) } })}
        />
        {scheduleImport.row}
      </ListSection>
      {scheduleImport.sheet}
    </>
  );
}

const PILL_MS = 240;
const PILL_MAX = 52;
const PILL_MIN = 44;
const STRIP_PAD = 6;

/** Синий овал под выбранным днём: скользит к новой ячейке (240 мс, замедление к концу). */
function DayPill({ cell, height, color }: { cell: { x: number; width: number }; height: number; color: string }) {
  const reduced = useReducedMotion();
  const width = Math.min(PILL_MAX, Math.max(PILL_MIN, cell.width));
  const left = cell.x + (cell.width - width) / 2;
  const x = useSharedValue(left);
  const first = useRef(true);

  useEffect(() => {
    if (first.current || reduced) {
      first.current = false;
      x.set(left);
      return;
    }
    x.set(withTiming(left, { duration: PILL_MS, easing: Easing.out(Easing.cubic) }));
  }, [left, reduced, x]);

  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: 0, top: STRIP_PAD, width, height, borderRadius: 999, backgroundColor: color }, animated]}
    />
  );
}

function dayTitle(date: string, weekday: number, isToday: boolean): string {
  return `${WEEKDAY_FULL[weekday]}, ${formatDayMonth(date)}${isToday ? ' · сегодня' : ''}`;
}

/** Заголовок дня, когда пар нет (у ListSection без строк карточки нет — рисуем сами). */
function DayHeader({ date, weekday, isToday }: { date: string; weekday: number; isToday: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.dayHeader}>
      <ThemedText style={[styles.dayHeaderText, { color: theme.textSecondary }]} accessibilityRole="header">
        {dayTitle(date, weekday, isToday).toUpperCase()}
      </ThemedText>
      <AddForDay weekday={weekday} />
    </View>
  );
}

function AddForDay({ weekday }: { weekday: number }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Добавить пару: ${WEEKDAY_FULL[weekday]}`}
      hitSlop={10}
      onPress={() => router.push({ pathname: '/lesson-edit', params: { weekday: String(weekday) } })}>
      <Ionicons name="add" size={22} color={theme.tint} />
    </Pressable>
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

function SmallArrow({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      style={({ pressed }) => [styles.arrow, pressed && styles.pressed]}>
      <Ionicons name={icon} size={16} color={theme.tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  strip: { flexDirection: 'row', padding: 6, borderRadius: Radius.md, gap: 2 },
  dayCell: { flex: 1, alignItems: 'center' },
  dayPill: { minWidth: 44, maxWidth: 52, width: '100%', alignItems: 'center', paddingTop: 9, paddingBottom: 8, borderRadius: 999, gap: 4 },
  dayLetter: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  dayLetterStrong: { fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 3, height: 10, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  moreLabel: { fontSize: 10, lineHeight: 10, fontWeight: '700' },
  weekLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: -6, paddingHorizontal: 4 },
  weekLineText: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 18 },
  backPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, marginTop: -8 },
  backPillText: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  arrow: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  dayBlock: { gap: 8 },
  dayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 22 },
  dayHeaderText: { fontSize: 13, lineHeight: 18, letterSpacing: 0.2 },
  empty: { borderRadius: Radius.md, paddingVertical: 36, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 17, textAlign: 'center' },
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
