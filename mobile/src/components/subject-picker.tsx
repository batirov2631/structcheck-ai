/**
 * Выбор предмета (2026-12-16): на форме — строка «Предмет ›» с выбранным значением, по нажатию снизу выезжает
 * окно «Выбор предмета»: поиск, все предметы по алфавиту (одинаковые и почти одинаковые — одним пунктом),
 * «+ Другой предмет», «Без предмета». «Изменить» — переименовать, удалить, объединить предметы во всех парах,
 * дедлайнах и делах. Используется в «Новый дедлайн», редакторе пары и «Новое дело».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appAlert } from '@/components/app-alert';
import { ThemedText } from '@/components/themed-text';
import { SYSTEM_FONT } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { filterSubjects, findSubject, matchExistingSubject, pluralRu, type SubjectEntry } from '@/subjects/subjects';
import { useSubjects } from '@/subjects/use-subjects';

type Props = {
  value: string;
  onChange: (subject: string) => void;
  /** Можно «Без предмета» (у пары предмет обязателен — нельзя). */
  allowNone?: boolean;
  /** Подсветить строку как ошибку (не выбран обязательный предмет). */
  invalid?: boolean;
  /** Подпись в строке: «Предмет» или «Предмет *». */
  label?: string;
};

/** Строка на форме: «Предмет  Металлические конструкции ›» или «Не выбран». */
export function SubjectField({ value, onChange, allowNone = true, invalid = false, label = 'Предмет' }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Предмет: ${value || 'не выбран'}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          { backgroundColor: theme.backgroundElement },
          invalid && { borderColor: theme.danger, borderWidth: 1 },
          pressed && { backgroundColor: theme.backgroundSelected },
        ]}>
        <ThemedText style={styles.fieldLabel}>{label}</ThemedText>
        <ThemedText style={styles.fieldValue} themeColor={value ? 'text' : 'textSecondary'} numberOfLines={2}>
          {value || 'Не выбран'}
        </ThemedText>
        <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
      </Pressable>
      <SubjectSheet visible={open} value={value} allowNone={allowNone} onChange={onChange} onClose={() => setOpen(false)} />
    </>
  );
}

/** Окно «Выбор предмета» снизу. */
export function SubjectSheet({
  visible,
  value,
  allowNone = true,
  onChange,
  onClose,
}: Props & { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { list, usage, rename, remove } = useSubjects();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  // «Готово» на клавиатуре и потеря фокуса приходят оба — переименовываем один раз.
  const renameOpen = useRef<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [keep, setKeep] = useState('');

  const selected = findSubject(list, value);
  const shown = filterSubjects(list, query);
  const pickedEntries = list.filter((e) => picked.includes(e.name));

  function reset() {
    setQuery('');
    setEditing(false);
    setCustom(null);
    setRenaming(null);
    setPicked([]);
    setMerging(false);
  }

  function close() {
    reset();
    onClose();
  }

  function choose(subject: string) {
    haptic.tick();
    onChange(subject);
    close();
  }

  function finishRename(entry: SubjectEntry) {
    if (renameOpen.current !== entry.name) return;
    renameOpen.current = null;
    const to = renameText.replace(/\s+/g, ' ').trim();
    setRenaming(null);
    if (to === '' || to === entry.name) return;
    rename(entry.variants, to);
    if (entry.variants.includes(value)) onChange(to);
    haptic.success();
  }

  function askRemove(entry: SubjectEntry) {
    const used = usage(entry.variants);
    if (used.lessons > 0) {
      appAlert(
        `Нельзя удалить «${entry.name}»`,
        `Предмет есть в ${pluralRu(used.lessons, 'паре', 'парах', 'парах')} расписания, а у пары предмет обязателен. Переименуйте его или объедините с другим.`,
      );
      return;
    }
    const parts = [
      used.deadlines > 0 ? pluralRu(used.deadlines, 'дедлайне', 'дедлайнах', 'дедлайнах') : '',
      used.todos > 0 ? pluralRu(used.todos, 'деле', 'делах', 'делах') : '',
    ].filter(Boolean);
    appAlert(
      `Удалить «${entry.name}»?`,
      parts.length > 0
        ? `Предмет есть в ${parts.join(' и ')}. Они останутся, но без предмета.`
        : 'Предмет пропадёт из списка.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: () => {
            const result = remove(entry.variants);
            if (result.ok && entry.variants.includes(value)) onChange('');
            setPicked((p) => p.filter((n) => n !== entry.name));
          },
        },
      ],
    );
  }

  function startMerge() {
    if (pickedEntries.length < 2) return;
    // По умолчанию — самое частое название, при равенстве — более полное (длинное).
    setKeep([...pickedEntries].sort((a, b) => b.count - a.count || b.name.length - a.name.length)[0].name);
    setMerging(true);
  }

  function finishMerge() {
    const variants = pickedEntries.flatMap((e) => e.variants);
    rename(variants, keep);
    if (variants.includes(value)) onChange(keep);
    haptic.success();
    setPicked([]);
    setMerging(false);
  }

  const headerLeft = merging ? 'Отмена' : 'Закрыть';
  const headerRight = merging ? '' : editing ? 'Готово' : 'Изменить';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Закрыть окно" onPress={close} />
        <View style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={[styles.grabber, { backgroundColor: theme.separator }]} />
          <View style={styles.header}>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={merging ? () => setMerging(false) : close} style={styles.headerSide}>
              <ThemedText style={[styles.headerButton, { color: theme.tint }]}>{headerLeft}</ThemedText>
            </Pressable>
            <ThemedText style={styles.headerTitle} numberOfLines={1}>
              {merging ? 'Объединить' : editing ? 'Предметы' : 'Выбор предмета'}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              disabled={headerRight === ''}
              onPress={() => {
                if (editing) {
                  setEditing(false);
                  setRenaming(null);
                  setPicked([]);
                } else {
                  setCustom(null);
                  setEditing(true);
                }
              }}
              style={[styles.headerSide, styles.headerRight]}>
              <ThemedText style={[styles.headerButton, styles.headerBold, { color: theme.tint }]}>{headerRight}</ThemedText>
            </Pressable>
          </View>

          {merging ? (
            <ScrollView contentContainerStyle={styles.body}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                Какое название оставить? Оно заменит остальные во всех парах, дедлайнах и делах.
              </ThemedText>
              <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
                {pickedEntries.map((e, i) => (
                  <Pressable
                    key={e.name}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: keep === e.name }}
                    accessibilityLabel={`Оставить название: ${e.name}`}
                    onPress={() => setKeep(e.name)}
                    style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator }]}>
                    <Ionicons
                      name={keep === e.name ? 'radio-button-on' : 'radio-button-off'}
                      size={22}
                      color={keep === e.name ? theme.tint : theme.textSecondary}
                    />
                    <ThemedText style={styles.rowText}>{e.name}</ThemedText>
                  </Pressable>
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={finishMerge}
                style={({ pressed }) => [styles.bigButton, { backgroundColor: theme.tint }, pressed && styles.pressed]}>
                <ThemedText style={styles.bigButtonText}>Объединить в «{keep}»</ThemedText>
              </Pressable>
            </ScrollView>
          ) : (
            <>
              <View style={[styles.search, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="search" size={17} color={theme.textSecondary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Поиск"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.searchInput, { color: theme.text }]}
                  accessibilityLabel="Поиск предмета"
                  returnKeyType="search"
                  clearButtonMode="while-editing"
                />
              </View>

              <ScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets>
                {shown.length > 0 && (
                  <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
                    {shown.map((e, i) => {
                      const sep = i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator };
                      if (!editing) {
                        const isSelected = selected?.name === e.name;
                        return (
                          <Pressable
                            key={e.name}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isSelected }}
                            onPress={() => choose(e.name)}
                            style={({ pressed }) => [styles.row, sep, pressed && { backgroundColor: theme.backgroundSelected }]}>
                            <ThemedText style={styles.rowText}>{e.name}</ThemedText>
                            {isSelected && <Ionicons name="checkmark" size={22} color={theme.tint} />}
                          </Pressable>
                        );
                      }
                      const isPicked = picked.includes(e.name);
                      return (
                        <View key={e.name} style={[styles.row, sep]}>
                          <Pressable accessibilityRole="button" accessibilityLabel={`Удалить предмет ${e.name}`} hitSlop={8} onPress={() => askRemove(e)}>
                            <Ionicons name="remove-circle" size={24} color={theme.danger} />
                          </Pressable>
                          {renaming === e.name ? (
                            <TextInput
                              value={renameText}
                              onChangeText={setRenameText}
                              autoFocus
                              selectTextOnFocus
                              onSubmitEditing={() => finishRename(e)}
                              onBlur={() => finishRename(e)}
                              returnKeyType="done"
                              accessibilityLabel={`Новое название для ${e.name}`}
                              style={[styles.renameInput, { color: theme.text, borderColor: theme.tint }]}
                            />
                          ) : (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Переименовать ${e.name}`}
                              style={styles.flex}
                              onPress={() => {
                                setRenameText(e.name);
                                setRenaming(e.name);
                                renameOpen.current = e.name;
                              }}>
                              <ThemedText style={styles.rowText}>{e.name}</ThemedText>
                            </Pressable>
                          )}
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isPicked }}
                            accessibilityLabel={`Отметить для объединения: ${e.name}`}
                            hitSlop={8}
                            onPress={() => setPicked((p) => (isPicked ? p.filter((n) => n !== e.name) : [...p, e.name]))}>
                            <Ionicons
                              name={isPicked ? 'checkmark-circle' : 'ellipse-outline'}
                              size={24}
                              color={isPicked ? theme.tint : theme.textSecondary}
                            />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
                {shown.length === 0 && list.length > 0 && (
                  <ThemedText themeColor="textSecondary" style={styles.empty}>
                    Ничего не найдено
                  </ThemedText>
                )}
                {list.length === 0 && (
                  <ThemedText themeColor="textSecondary" style={styles.empty}>
                    Предметов пока нет — добавьте пару или введите предмет вручную.
                  </ThemedText>
                )}

                {editing ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                      Нажмите на название, чтобы переименовать. Отметьте 2 и больше, чтобы объединить. Изменения — во всех
                      парах, дедлайнах и делах.
                    </ThemedText>
                    <Pressable
                      accessibilityRole="button"
                      disabled={pickedEntries.length < 2}
                      onPress={startMerge}
                      style={({ pressed }) => [
                        styles.bigButton,
                        { backgroundColor: theme.tint },
                        pickedEntries.length < 2 && styles.disabled,
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText style={styles.bigButtonText}>
                        Объединить{pickedEntries.length > 0 ? ` (${pickedEntries.length})` : ''}
                      </ThemedText>
                    </Pressable>
                  </>
                ) : (
                  <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
                    {custom === null ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setCustom(query)}
                        style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.backgroundSelected }]}>
                        <Ionicons name="add-circle-outline" size={22} color={theme.tint} />
                        <ThemedText style={[styles.rowText, { color: theme.tint }]}>Другой предмет</ThemedText>
                      </Pressable>
                    ) : (
                      <View style={styles.row}>
                        <Ionicons name="add-circle-outline" size={22} color={theme.tint} />
                        <TextInput
                          value={custom}
                          onChangeText={setCustom}
                          autoFocus
                          placeholder="Название предмета"
                          placeholderTextColor={theme.textSecondary}
                          returnKeyType="done"
                          onSubmitEditing={() => custom.trim() !== '' && choose(matchExistingSubject(custom, list))}
                          accessibilityLabel="Другой предмет"
                          style={[styles.customInput, { color: theme.text }]}
                        />
                        <Pressable
                          accessibilityRole="button"
                          disabled={custom.trim() === ''}
                          hitSlop={8}
                          onPress={() => choose(matchExistingSubject(custom, list))}>
                          <ThemedText style={[styles.headerBold, { color: theme.tint }, custom.trim() === '' && styles.disabled]}>
                            Готово
                          </ThemedText>
                        </Pressable>
                      </View>
                    )}
                    {allowNone && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: value === '' }}
                        onPress={() => choose('')}
                        style={({ pressed }) => [
                          styles.row,
                          { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.separator },
                          pressed && { backgroundColor: theme.backgroundSelected },
                        ]}>
                        <Ionicons name="remove-circle-outline" size={22} color={theme.textSecondary} />
                        <ThemedText style={styles.rowText}>Без предмета</ThemedText>
                        {value === '' && <Ionicons name="checkmark" size={22} color={theme.tint} />}
                      </Pressable>
                    )}
                  </View>
                )}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
  fieldLabel: { fontSize: 17 },
  fieldValue: { flex: 1, fontSize: 17, lineHeight: 22, textAlign: 'right' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { height: '88%', width: '100%', maxWidth: 640, alignSelf: 'center', borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 6 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  headerSide: { minWidth: 84 },
  headerRight: { alignItems: 'flex-end' },
  headerButton: { fontSize: 17 },
  headerBold: { fontWeight: '600' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 16, paddingHorizontal: 10, borderRadius: 10, height: 38 },
  searchInput: { flex: 1, fontSize: 17, fontFamily: SYSTEM_FONT, paddingVertical: 0 },
  body: { padding: 16, gap: 16 },
  card: { borderRadius: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16, paddingVertical: 10 },
  rowText: { flex: 1, fontSize: 17, lineHeight: 22 },
  renameInput: { flex: 1, fontSize: 17, fontFamily: SYSTEM_FONT, borderBottomWidth: 1, paddingVertical: 4 },
  customInput: { flex: 1, fontSize: 17, fontFamily: SYSTEM_FONT, paddingVertical: 4 },
  empty: { textAlign: 'center', paddingVertical: 12 },
  hint: { paddingHorizontal: 4 },
  bigButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  bigButtonText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
});
