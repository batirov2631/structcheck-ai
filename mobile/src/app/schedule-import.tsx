/**
 * Проверка расписания после импорта с помощью ИИ (2026-12-16).
 * Плашка «Распознано ИИ — проверьте перед сохранением», пары по дням с пометками «не распознано»,
 * правка и удаление каждой пары, «Добавить пару», «Задать тип всем нераспознанным»,
 * «Добавить к текущему» / «Заменить расписание». В расписание попадает только после «Сохранить».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { appAlert } from '@/components/app-alert';
import { ChoiceChips } from '@/components/choice-chips';
import { DateTimeField, dateToMinutes, minutesToDate } from '@/components/date-time-field';
import { PressableScale } from '@/components/motion';
import { Reveal } from '@/components/reveal';
import { staggerDelay } from '@/motion/timing';
import { SegmentedControl } from '@/components/segmented-control';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, SYSTEM_FONT } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { LESSON_TYPE_COLORS } from '@/home/today-view';
import { WEEKDAY_FULL, WEEKDAY_SHORT } from '@/schedule/dates';
import {
  applyExistingSubjects,
  countInvalid,
  countWithoutType,
  draftProblems,
  draftTimeLabel,
  emptyImportDraft,
  mergeImported,
  ONLINE_DEFAULT_TYPE,
  ONLINE_ROOM,
  setTypeForMissing,
  sortDrafts,
  toLessonDraft,
  type ImportDraft,
  type ImportMode,
} from '@/schedule/import';
import { clearPendingImport, peekPendingImport } from '@/schedule/import-client';
import { useSubjects } from '@/subjects/use-subjects';
import { LESSON_TYPE_LABELS, newLessonId, WEEK_REPEAT_LABELS, type LessonDraft, type LessonType, type WeekRepeat } from '@/schedule/lessons';
import { useLessons } from '@/schedule/lessons-context';
import { goBackOr } from '@/navigation/safe-nav';

const NOT_RECOGNIZED = 'не распознано';
const DAY_OPTIONS = WEEKDAY_SHORT.slice(0, 6).map((label, value) => ({ value, label }));
const TYPE_OPTIONS = (Object.keys(LESSON_TYPE_LABELS) as LessonType[]).map((value) => ({ value, label: LESSON_TYPE_LABELS[value] }));
const SHORT_TYPE: Record<LessonType, string> = { lecture: 'Лекция', practice: 'Практика', lab: 'Лаб.' };
const REPEAT_OPTIONS = (Object.keys(WEEK_REPEAT_LABELS) as WeekRepeat[]).map((value) => ({ value, label: WEEK_REPEAT_LABELS[value] }));
const MODES = [
  { value: 'append', label: 'Добавить к текущему' },
  { value: 'replace', label: 'Заменить расписание' },
] as const;

export default function ScheduleImportScreen() {
  const theme = useTheme();
  const { lessons, setAllLessons } = useLessons();
  // Черновики забираем из памяти один раз; пусто (например, открыли ссылку напрямую) — пустой список.
  const subjects = useSubjects();
  // Предмет почти как существующий — берём существующее название (без дублей в списке предметов).
  const [drafts, setDrafts] = useState<ImportDraft[]>(() => sortDrafts(applyExistingSubjects(peekPendingImport() ?? [], subjects.list)));
  // Экран закрыли (сохранили или вышли) — черновики в памяти больше не нужны.
  useEffect(() => () => clearPendingImport(), []);
  const [mode, setMode] = useState<ImportMode>('append');
  const [editing, setEditing] = useState<ImportDraft | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  // Порядок пар при открытии экрана — для появления по одной. Позже (правка, новая пара) — без задержки.
  const [firstOrder] = useState(() => new Map(drafts.map((d, i) => [d.key, i])));
  const [openedAt] = useState(() => Date.now());
  function revealDelay(key: string): number {
    const i = firstOrder.get(key);
    return i === undefined || Date.now() - openedAt > 1500 ? 0 : staggerDelay(i);
  }

  const invalid = countInvalid(drafts);
  const withoutType = countWithoutType(drafts);

  function saveDraft(d: ImportDraft) {
    setDrafts((list) => sortDrafts(list.some((x) => x.key === d.key) ? list.map((x) => (x.key === d.key ? d : x)) : [...list, d]));
    setEditing(null);
  }

  function remove(key: string) {
    haptic.tick();
    setDrafts((list) => list.filter((x) => x.key !== key));
    setEditing(null);
  }

  function commit() {
    const ready = drafts.map(toLessonDraft).filter((d): d is LessonDraft => d !== null);
    const result = mergeImported(lessons, ready, mode, newLessonId);
    setAllLessons(result.lessons);
    haptic.success();
    const skipped = result.skipped > 0 ? ` Повторов пропущено: ${result.skipped}.` : '';
    appAlert('Расписание сохранено', `Добавлено пар: ${result.added}.${skipped}`);
    goBackOr(router, '/home');
  }

  function save() {
    if (drafts.length === 0) return;
    if (invalid > 0) {
      setShowProblems(true);
      haptic.error();
      appAlert('Проверьте пары', `Нужно исправить пар: ${invalid}. Они отмечены оранжевым — укажите день, время, предмет и тип.`);
      return;
    }
    if (mode === 'replace' && lessons.length > 0) {
      appAlert('Заменить расписание?', `Текущие пары (${lessons.length}) будут удалены и заменены импортированными (${drafts.length}).`, [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Заменить', style: 'destructive', onPress: commit },
      ]);
      return;
    }
    commit();
  }

  // Группы по дням; нераспознанный день — в конце.
  const groups: { title: string; items: ImportDraft[] }[] = [];
  for (const d of drafts) {
    const title = d.weekday === null ? 'День не распознан' : WEEKDAY_FULL[d.weekday];
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(d);
    else groups.push({ title, items: [d] });
  }

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen options={{ title: 'Проверка расписания' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
          <Ionicons name="sparkles" size={16} color={theme.warningText} />
          <ThemedText type="smallBold" style={[styles.flexShrink, { color: theme.warningText }]}>
            Распознано ИИ — проверьте перед сохранением
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.lead}>
          Пар: {drafts.length}
          {invalid > 0 ? ` · нужно исправить: ${invalid}` : ' · всё заполнено'}. Нажмите на пару, чтобы изменить.
        </ThemedText>

        {withoutType >= 2 && (
          <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="smallBold">Задать тип всем нераспознанным</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Тип не распознан или предположен у пар: {withoutType}. Остальные не изменятся.
            </ThemedText>
            <View style={styles.typeRow}>
              {TYPE_OPTIONS.map((o) => (
                <PressableScale
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityLabel={`Задать тип всем нераспознанным: ${o.label}`}
                  onPress={() => {
                    haptic.tick();
                    setDrafts((list) => setTypeForMissing(list, o.value));
                  }}
                  style={[styles.typeButton, { borderColor: LESSON_TYPE_COLORS[o.value] }]}>
                  <View style={[styles.dot, { backgroundColor: LESSON_TYPE_COLORS[o.value] }]} />
                  <ThemedText type="smallBold">{SHORT_TYPE[o.value]}</ThemedText>
                </PressableScale>
              ))}
            </View>
          </View>
        )}

        {groups.map((g) => (
          <View key={g.title} style={styles.group}>
            <ThemedText type="small" themeColor="textSecondary" style={[styles.groupTitle, g.title === 'День не распознан' && { color: theme.warningText }]}>
              {g.title.toUpperCase()}
            </ThemedText>
            <View style={[styles.list, { backgroundColor: theme.backgroundElement }]}>
              {g.items.map((d, i) => (
                // Пары появляются по одной (40 мс); добавленные потом — сразу.
                <Reveal key={d.key} delay={revealDelay(d.key)} dy={10}>
                  <DraftRow
                    draft={d}
                    first={i === 0}
                    highlight={showProblems}
                    onPress={() => setEditing(d)}
                    onRemove={() => remove(d.key)}
                  />
                </Reveal>
              ))}
            </View>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing(emptyImportDraft())}
          style={({ pressed }) => [styles.addRow, { backgroundColor: theme.backgroundElement }, pressed && styles.pressed]}>
          <Ionicons name="add-circle" size={22} color={theme.tint} />
          <ThemedText style={{ color: theme.tint }}>Добавить пару</ThemedText>
        </Pressable>

        <View style={styles.modeBlock}>
          <SegmentedControl options={MODES} value={mode} onChange={setMode} accessibilityLabel="Как сохранить" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.modeHint}>
            {mode === 'append'
              ? `К ${lessons.length} текущим парам добавятся новые; одинаковые пары не повторятся.`
              : lessons.length > 0
                ? `Текущие пары (${lessons.length}) будут удалены.`
                : 'Сейчас расписание пустое.'}
          </ThemedText>
        </View>

        <PressableScale
          accessibilityRole="button"
          disabled={drafts.length === 0}
          onPress={save}
          style={[styles.saveButton, { backgroundColor: theme.primary }, (drafts.length === 0 || invalid > 0) && styles.dim]}>
          <ThemedText type="smallBold" style={styles.saveText}>
            Сохранить
          </ThemedText>
        </PressableScale>
        <Pressable accessibilityRole="button" onPress={() => goBackOr(router, '/home')} hitSlop={8} style={styles.cancel}>
          <ThemedText type="small" themeColor="textSecondary">
            Выйти без сохранения
          </ThemedText>
        </Pressable>
      </ScrollView>

      <DraftEditor draft={editing} onClose={() => setEditing(null)} onSave={saveDraft} onRemove={remove} />
    </ThemedView>
  );
}

function DraftRow({
  draft,
  first,
  highlight,
  onPress,
  onRemove,
}: {
  draft: ImportDraft;
  first: boolean;
  highlight: boolean;
  onPress: () => void;
  onRemove: () => void;
}) {
  const theme = useTheme();
  const problems = draftProblems(draft);
  const warn = theme.warningText;
  const missing = (text: string) => <ThemedText type="small" style={{ color: warn, fontWeight: '600' }}>{text}</ThemedText>;
  // Кнопка «Удалить» — рядом со строкой, а не внутри неё (в веб-версии кнопка в кнопке — ошибка).
  return (
    <View
      style={[
        styles.row,
        !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator },
        highlight && problems.length > 0 && { backgroundColor: theme.warningSoft },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${draft.subject || 'Предмет не распознан'}, ${draftTimeLabel(draft)}. Изменить`}
        onPress={onPress}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
        <View style={[styles.typeBar, { backgroundColor: draft.type ? LESSON_TYPE_COLORS[draft.type] : theme.separator }]} />
        <View style={styles.rowBody}>
          {draft.subject ? <ThemedText style={styles.subject}>{draft.subject}</ThemedText> : missing(`Предмет: ${NOT_RECOGNIZED}`)}
          <View style={styles.meta}>
            {draft.startMin !== null && draft.endMin !== null && draft.endMin > draft.startMin ? (
              <ThemedText type="small" themeColor="textSecondary">{draftTimeLabel(draft)}</ThemedText>
            ) : (
              missing(`время: ${NOT_RECOGNIZED}`)
            )}
            {!draft.typeAssumed && <ThemedText type="small" themeColor="textSecondary">·</ThemedText>}
            {draft.type && !draft.typeAssumed ? (
              <ThemedText type="small" themeColor="textSecondary">{SHORT_TYPE[draft.type]}</ThemedText>
            ) : draft.type ? null : (
              missing(`тип: ${NOT_RECOGNIZED}`)
            )}
            {draft.repeat !== 'every' && (
              <ThemedText type="small" themeColor="textSecondary">· {draft.repeat === 'even' ? 'чётные' : 'нечётные'}</ThemedText>
            )}
          </View>
          {draft.typeAssumed && <AssumedTypeNote />}
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {draft.room === ONLINE_ROOM ? ONLINE_ROOM : draft.room ? `ауд. ${draft.room}` : `ауд.: ${NOT_RECOGNIZED}`}
            {' · '}
            {draft.teacher ? draft.teacher : `преподаватель: ${NOT_RECOGNIZED}`}
          </ThemedText>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Удалить пару" hitSlop={10} onPress={onRemove} style={styles.trash}>
        <Ionicons name="trash-outline" size={20} color={theme.danger} />
      </Pressable>
    </View>
  );
}

/** Правка одной пары. Изменения — только в списке на экране проверки, не в расписании. */
function DraftEditor({
  draft,
  onClose,
  onSave,
  onRemove,
}: {
  draft: ImportDraft | null;
  onClose: () => void;
  onSave: (d: ImportDraft) => void;
  onRemove: (key: string) => void;
}) {
  return (
    <Modal visible={draft !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {draft && <EditorBody key={draft.key} initial={draft} onClose={onClose} onSave={onSave} onRemove={onRemove} />}
    </Modal>
  );
}

function EditorBody({
  initial,
  onClose,
  onSave,
  onRemove,
}: {
  initial: ImportDraft;
  onClose: () => void;
  onSave: (d: ImportDraft) => void;
  onRemove: (key: string) => void;
}) {
  const theme = useTheme();
  const [d, setD] = useState<ImportDraft>(initial);
  const patch = (p: Partial<ImportDraft>) => setD((x) => ({ ...x, ...p }));
  const problems = draftProblems(d);
  const inputStyle = [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }];
  const flag = (show: boolean) =>
    show ? (
      <ThemedText type="small" style={{ color: theme.warningText, fontWeight: '600' }}>
        {NOT_RECOGNIZED}
      </ThemedText>
    ) : null;

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['bottom']}>
        <View style={[styles.bar, { borderBottomColor: theme.separator }]}>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10}>
            <ThemedText style={{ color: theme.tint }}>Отмена</ThemedText>
          </Pressable>
          <ThemedText type="smallBold" style={styles.barTitle}>
            Пара
          </ThemedText>
          <Pressable accessibilityRole="button" onPress={() => onSave(d)} hitSlop={10}>
            <ThemedText type="smallBold" style={{ color: theme.tint }}>
              Готово
            </ThemedText>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.editor} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
          <Field label="Предмет *" flag={flag(problems.includes('subject'))}>
            <TextInput
              accessibilityLabel="Предмет"
              style={inputStyle}
              value={d.subject}
              onChangeText={(subject) => patch({ subject })}
              placeholder="Например, Строительная механика"
              placeholderTextColor={theme.textSecondary}
              maxLength={100}
            />
          </Field>
          <Field label="День недели *" flag={flag(problems.includes('weekday'))}>
            <ChoiceChips options={DAY_OPTIONS} value={d.weekday ?? -1} onChange={(weekday) => patch({ weekday })} />
          </Field>
          <Field label="Время *" flag={flag(problems.includes('time'))}>
            {d.startMin === null || d.endMin === null ? (
              <PressableScale
                accessibilityRole="button"
                onPress={() => patch({ startMin: d.startMin ?? 8 * 60 + 30, endMin: d.endMin ?? (d.startMin ?? 8 * 60 + 30) + 80 })}
                style={[styles.chipButton, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="time-outline" size={18} color={theme.tint} />
                <ThemedText style={{ color: theme.tint }}>Указать время</ThemedText>
              </PressableScale>
            ) : (
              <View style={styles.timeRow}>
                <ThemedText type="small" themeColor="textSecondary">
                  Начало
                </ThemedText>
                <DateTimeField
                  mode="time"
                  value={minutesToDate(d.startMin)}
                  displayValue={draftTimeLabel(d).split('–')[0]}
                  onChange={(t) => patch({ startMin: dateToMinutes(t) })}
                  accessibilityLabel="Начало пары"
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Конец
                </ThemedText>
                <DateTimeField
                  mode="time"
                  value={minutesToDate(d.endMin)}
                  displayValue={draftTimeLabel(d).split('–')[1] ?? ''}
                  onChange={(t) => patch({ endMin: dateToMinutes(t) })}
                  accessibilityLabel="Конец пары"
                />
              </View>
            )}
            {d.startMin !== null && d.endMin !== null && d.endMin <= d.startMin && (
              <ThemedText type="small" style={{ color: theme.danger }}>
                Конец пары должен быть позже начала
              </ThemedText>
            )}
          </Field>
          <Field label="Тип *" flag={flag(problems.includes('type'))}>
            {d.typeAssumed && <AssumedTypeNote />}
            <ChoiceChips
              options={TYPE_OPTIONS}
              value={(d.type ?? '') as LessonType}
              onChange={(type) => patch({ type, typeAssumed: false })}
            />
          </Field>
          <Field label="Повтор" flag={initial.unrecognized.repeat && d.repeat === 'every' ? (
            <ThemedText type="small" themeColor="textSecondary">
              не распознано — по умолчанию каждую неделю
            </ThemedText>
          ) : null}>
            <ChoiceChips options={REPEAT_OPTIONS} value={d.repeat} onChange={(repeat) => patch({ repeat })} />
          </Field>
          <Field label="Аудитория" flag={flag(d.room.trim() === '' && initial.unrecognized.room)}>
            <TextInput
              accessibilityLabel="Аудитория"
              style={inputStyle}
              value={d.room}
              onChangeText={(room) => patch({ room })}
              placeholder="Необязательно"
              placeholderTextColor={theme.textSecondary}
              maxLength={100}
            />
          </Field>
          <Field label="Преподаватель" flag={flag(d.teacher.trim() === '' && initial.unrecognized.teacher)}>
            <TextInput
              accessibilityLabel="Преподаватель"
              style={inputStyle}
              value={d.teacher}
              onChangeText={(teacher) => patch({ teacher })}
              placeholder="Необязательно"
              placeholderTextColor={theme.textSecondary}
              maxLength={100}
            />
          </Field>
          <Pressable accessibilityRole="button" onPress={() => onRemove(d.key)} style={styles.removeButton} hitSlop={6}>
            <ThemedText style={{ color: theme.danger }}>Удалить пару</ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** Тип онлайн-пары поставлен кодом по умолчанию: светло-оранжевая плашка «проверьте». Сохранять можно. */
function AssumedTypeNote() {
  const theme = useTheme();
  return (
    <View style={[styles.assumed, { backgroundColor: theme.warningSoft }]}>
      <ThemedText type="small" style={{ color: theme.warningText }}>
        <ThemedText type="smallBold" style={{ color: theme.warningText }}>{SHORT_TYPE[ONLINE_DEFAULT_TYPE]}</ThemedText> · онлайн → лекция по умолчанию, проверьте
      </ThemedText>
    </View>
  );
}

function Field({ label, flag, children }: { label: string; flag: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <View style={styles.fieldHead}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
        {flag}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12 },
  lead: { paddingHorizontal: Spacing.one, marginTop: -Spacing.one },
  card: { padding: Spacing.three, borderRadius: 14, gap: 6 },
  typeRow: { flexDirection: 'row', gap: Spacing.two, marginTop: 4, flexWrap: 'wrap' },
  typeButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  group: { gap: 6 },
  groupTitle: { fontSize: 13, paddingHorizontal: 16, letterSpacing: 0.2 },
  list: { borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingRight: 10 },
  typeBar: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginLeft: 10 },
  rowBody: { flex: 1, gap: 2 },
  subject: { fontSize: 16, fontWeight: '600' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' },
  trash: { padding: 6 },
  assumed: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginVertical: 2 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 12 },
  modeBlock: { gap: 6 },
  modeHint: { textAlign: 'center', paddingHorizontal: Spacing.two },
  saveButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
  dim: { opacity: 0.5 },
  cancel: { alignSelf: 'center', padding: Spacing.one },
  pressed: { opacity: 0.6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  barTitle: { fontSize: 17 },
  editor: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  field: { gap: 6 },
  fieldHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: { fontSize: 17, paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: 10, fontFamily: SYSTEM_FONT },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  chipButton: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10 },
  removeButton: { alignSelf: 'center', marginTop: Spacing.three, padding: Spacing.two },
});
