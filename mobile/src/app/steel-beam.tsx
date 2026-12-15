/**
 * «Стальная балка» — ввод данных для проверки по СП РК EN 1993-1-1.
 * Считает код по кнопке «Проверить» (экран результата). «Пример из НТП» подставляет только то,
 * что есть в примере; «по фото строки сортамента» — значения с пометкой «проверьте».
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ActionSheet, type SheetGroup } from '@/components/action-sheet';
import { ChoiceChips } from '@/components/choice-chips';
import { PressableScale } from '@/components/motion';
import { FormField } from '@/components/number-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useServerAddress } from '@/chat/use-server-address';
import { STEEL_GRADES } from '@/core/beam/steelBeam';
import { applyToFields, requestFieldsFor, type PhotoStatus } from '@/photo/apply';
import { extractFromPhoto } from '@/photo/client';
import { pickPhoto } from '@/photo/pick';
import {
  applyDemoExample,
  applyExample,
  BEAM_FIELDS,
  CALC_ID,
  DEMO_EXAMPLES,
  EMPTY_FORM,
  formWarnings,
  NTP_EXAMPLES,
  parseSteelForm,
  PHOTO_TITLE,
  SECTION_FIELDS,
  SKETCH_CALC_ID,
  SKETCH_TITLE,
  applySketch,
  sketchRequestFields,
  type DemoExample,
  type NtpExample,
  type SteelForm,
} from '@/steel/form';

import { appAlert } from '@/components/app-alert';
type Notice = { tone: 'info' | 'error'; text: string } | null;
type PhotoMode = 'sketch' | 'section';

/** Полное описание расчёта (по ⓘ); на экране — одна короткая строка. */
// Неразрывные пробелы и дефисы: на узком экране «СП РК EN 1993-1-1» переносится целиком.
const SCOPE_SHORT = 'Шарнирная балка, равномерная нагрузка · СП\u00A0РК\u00A0EN\u00A01993\u20111\u20111';
const SCOPE_FULL =
  'Проверка по СП РК EN 1993-1-1:2005/2011. Прокатный двутавр, шарнирная балка, равномерная нагрузка по всему пролёту. ' +
  'Изгиб, срез, прогиб. Балка раскреплена от бокового выпучивания (устойчивость плоской формы изгиба не проверяется).';

/** Пометка у обозначения профиля и стали (у числовых полей она внутри FormField). */
function PhotoMark({ status }: { status?: PhotoStatus }) {
  const theme = useTheme();
  if (!status) return null;
  return (
    <ThemedText type="small" style={{ color: theme.accentText }}>
      {status === 'filled' ? '📷 распознано по фото — проверьте' : 'не удалось уверенно распознать — выберите вручную'}
    </ThemedText>
  );
}

export default function SteelBeamInputScreen() {
  const theme = useTheme();
  const address = useServerAddress();
  const [form, setForm] = useState<SteelForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [photoStatus, setPhotoStatus] = useState<Record<string, PhotoStatus>>({});
  const [photoBusy, setPhotoBusy] = useState<PhotoMode | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  // Какой пример подставлен (плашка «Заполнено: …» с крестиком); правка полей пример не сбрасывает.
  const [filledWith, setFilledWith] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  function clearMark(key: string) {
    setPhotoStatus(({ [key]: _p, ...rest }) => rest);
  }

  function setValue(key: string, value: string) {
    setForm((f) => ({ ...f, values: { ...f.values, [key]: value } }));
    setErrors(({ [key]: _e, ...rest }) => rest);
    clearMark(key);
  }

  function applyNtpExample(ex: NtpExample) {
    setForm(applyExample(ex));
    setErrors({});
    setPhotoStatus({});
    setFilledWith(`НТП, ${ex.title.split(' — ')[0].toLowerCase()}`);
    setNotice({ tone: 'info', text: `${ex.source}. ${ex.missing}` });
  }

  function applyDemo(ex: DemoExample) {
    haptic.tick();
    setForm(applyDemoExample(ex));
    setErrors({});
    setPhotoStatus({});
    setFilledWith(ex.title.split(' — ')[0]);
    setNotice(null);
  }

  /** Крестик на плашке «Заполнено»: поля очищаются. */
  function resetForm() {
    haptic.tick();
    setForm(EMPTY_FORM);
    setErrors({});
    setPhotoStatus({});
    setFilledWith(null);
    setNotice(null);
  }

  function askExample() {
    appAlert('Пример из НТП', 'НТП РК 03-01-1.1-2011 (решённые примеры). Подставятся только данные из примера.', [
      ...NTP_EXAMPLES.map((ex) => ({ text: ex.title, onPress: () => applyNtpExample(ex) })),
      { text: 'Отмена', style: 'cancel' as const },
    ]);
  }

  /** mode: 'sketch' — эскиз (пролёт, нагрузки, профиль, сталь); 'section' — строка сортамента. */
  async function fillFromPhoto(mode: PhotoMode, source: 'camera' | 'library') {
    if (!address.ok) {
      setNotice({ tone: 'error', text: address.message });
      return;
    }
    setNotice(null);
    const photo = await pickPhoto(source);
    if (!photo.ok) {
      if (!photo.cancelled) setNotice({ tone: 'error', text: photo.message });
      return;
    }
    setPhotoBusy(mode);
    const outcome = await extractFromPhoto(address.url, {
      imageBase64: photo.base64,
      mimeType: photo.mimeType,
      ...(mode === 'sketch'
        ? { calcId: SKETCH_CALC_ID, calcTitle: SKETCH_TITLE, fields: sketchRequestFields() }
        : { calcId: CALC_ID, calcTitle: PHOTO_TITLE, fields: requestFieldsFor(SECTION_FIELDS) }),
    });
    setPhotoBusy(null);
    if (!outcome.ok) {
      haptic.error();
      setNotice({ tone: 'error', text: outcome.message });
      return;
    }

    let filled: number;
    let total: number;
    if (mode === 'sketch') {
      const applied = applySketch(form, outcome.fields);
      setForm(applied.form);
      setPhotoStatus((s) => ({ ...s, ...applied.status }));
      filled = applied.filledCount;
      total = sketchRequestFields().length;
    } else {
      const applied = applyToFields(SECTION_FIELDS, outcome.fields);
      setForm((f) => ({ ...f, values: { ...f.values, ...applied.values } }));
      setPhotoStatus((s) => ({ ...s, ...applied.status }));
      filled = applied.filledCount;
      total = SECTION_FIELDS.length;
    }
    setErrors({});
    if (filled === 0) {
      haptic.error();
      setNotice({ tone: 'error', text: 'Не удалось уверенно распознать значения. Введите их вручную или сфотографируйте ближе.' });
    } else {
      haptic.success();
      setNotice({
        tone: 'info',
        text:
          `Распознано полей: ${filled} из ${total}. Проверьте значения с оранжевой рамкой` +
          (mode === 'sketch' ? '; характеристики сечения — по сортаменту.' : ' по таблице сортамента.'),
      });
    }
  }

  function askPhoto(mode: PhotoMode) {
    // Веб-версия: сразу окно выбора файла (в нём на iPhone есть «Снять фото»), без лишнего вопроса.
    if (Platform.OS === 'web') {
      fillFromPhoto(mode, 'library');
      return;
    }
    appAlert(
      mode === 'sketch' ? 'Фото эскиза' : 'Строка сортамента',
      (mode === 'sketch'
        ? 'Сфотографируйте эскиз балки или условие задачи: пролёт, нагрузки, профиль, сталь.'
        : 'Сфотографируйте одну строку таблицы сортамента вместе с шапкой (единицы измерения).') +
        ' Фото уходит в Google Gemini — без личных данных.',
      [
        { text: 'Камера', onPress: () => fillFromPhoto(mode, 'camera') },
        { text: 'Галерея', onPress: () => fillFromPhoto(mode, 'library') },
        { text: 'Отмена', style: 'cancel' },
      ],
    );
  }

  function check() {
    const parsed = parseSteelForm(form);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      haptic.error();
      setNotice({ tone: 'error', text: 'Исправьте поля, отмеченные красным.' });
      return;
    }
    setNotice(null);
    const fromPhoto = Object.keys(photoStatus).filter((k) => photoStatus[k] === 'filled');
    const open = () => {
      haptic.light();
      router.push({
        pathname: '/steel-beam-result',
        params: { form: JSON.stringify(form), photo: JSON.stringify(fromPhoto) },
      });
    };
    const warnings = formWarnings(parsed.input);
    if (warnings.length === 0) {
      open();
      return;
    }
    haptic.error();
    appAlert('Проверьте данные', warnings.join('\n\n'), [
      { text: 'Исправить', style: 'cancel' },
      { text: 'Всё равно проверить', onPress: open },
    ]);
  }

  const sheetGroups: SheetGroup[] = [
    {
      title: 'Примеры',
      items: DEMO_EXAMPLES.map((ex) => ({ key: ex.id, title: ex.title, caption: ex.caption, onPress: () => applyDemo(ex) })),
    },
    {
      title: 'Автоматически',
      items: [
        { key: 'sketch', title: 'По фото эскиза', disabled: photoBusy !== null, onPress: () => askPhoto('sketch') },
        { key: 'section', title: 'По фото строки сортамента', disabled: photoBusy !== null, onPress: () => askPhoto('section') },
        { key: 'ntp', title: 'Пример из НТП', onPress: askExample },
      ],
    },
  ];

  const field = (f: (typeof SECTION_FIELDS)[number]) => (
    <FormField
      key={f.key}
      field={f}
      value={form.values[f.key] ?? ''}
      error={errors[f.key]}
      photo={photoStatus[f.key]}
      onChange={(v) => setValue(f.key, v)}
    />
  );

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: 'Стальная балка',
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityHint="Примеры и заполнение по фото" hitSlop={10} onPress={() => setSheetOpen(true)}>
              <Text style={[styles.headerButton, { color: theme.tint }]}>Заполнить</Text>
            </Pressable>
          ),
        }}
      />
      <ActionSheet visible={sheetOpen} groups={sheetGroups} onClose={() => setSheetOpen(false)} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${SCOPE_SHORT}. Подробнее`}
          onPress={() => appAlert('Что проверяет расчёт', SCOPE_FULL)}
          hitSlop={6}
          style={styles.scope}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.scopeText}>
            {SCOPE_SHORT}
          </ThemedText>
          <Ionicons name="information-circle-outline" size={18} color={theme.tint} />
        </Pressable>
        {photoBusy && (
          <View style={[styles.pill, { backgroundColor: theme.backgroundElement }]}>
            <ActivityIndicator color={theme.tint} />
            <ThemedText type="small">{photoBusy === 'sketch' ? 'Распознаю эскиз…' : 'Распознаю строку сортамента…'}</ThemedText>
          </View>
        )}
        {filledWith && (
          <View style={[styles.pill, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="checkmark-circle" size={18} color={theme.success} />
            <ThemedText type="small" style={styles.pillText}>
              Заполнено: {filledWith}
            </ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel="Сбросить заполнение" hitSlop={10} onPress={resetForm}>
              <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
            </Pressable>
          </View>
        )}
        {notice && (
          <ThemedText type="small" style={[styles.notice, { color: notice.tone === 'error' ? theme.danger : theme.accentText }]}>
            {notice.text}
          </ThemedText>
        )}

        <ThemedText themeColor="textSecondary" style={styles.section}>
          Профиль и сталь
        </ThemedText>
        <View style={styles.field}>
          <ThemedText type="small" themeColor="textSecondary">
            Обозначение профиля
          </ThemedText>
          <TextInput
            accessibilityLabel="Обозначение профиля"
            style={[
              styles.text,
              { color: theme.text, backgroundColor: theme.backgroundElement },
              photoStatus.designation === 'filled' && { borderColor: theme.accent, borderWidth: 2 },
            ]}
            value={form.designation}
            onChangeText={(designation) => {
              setForm((f) => ({ ...f, designation }));
              clearMark('designation');
            }}
            placeholder="Например, 30Б1 или IPE 300"
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            maxLength={40}
          />
          <PhotoMark status={photoStatus.designation} />
        </View>
        <View style={styles.field}>
          <ThemedText type="small" themeColor="textSecondary">
            Сталь
          </ThemedText>
          <ChoiceChips
            options={STEEL_GRADES.map((g) => ({ value: g, label: g }))}
            value={form.grade}
            onChange={(grade) => {
              setForm((f) => ({ ...f, grade }));
              clearMark('grade');
            }}
          />
          {photoStatus.grade ? (
            <PhotoMark status={photoStatus.grade} />
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              fy — по Таблице 3.1 (EN 10025-2) в зависимости от толщины
            </ThemedText>
          )}
        </View>

        <ThemedText themeColor="textSecondary" style={styles.section}>
          Сечение (из сортамента)
        </ThemedText>
        {SECTION_FIELDS.map(field)}

        <ThemedText themeColor="textSecondary" style={styles.section}>
          Балка и нагрузки
        </ThemedText>
        {BEAM_FIELDS.map(field)}

        <PressableScale accessibilityRole="button" onPress={check} style={[styles.checkButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={styles.checkText}>
            Проверить
          </ThemedText>
        </PressableScale>

        <ThemedText type="small" themeColor="textSecondary" style={styles.disclaimer}>
          Предварительный расчёт, не заменяет проверку инженером.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  notice: { paddingHorizontal: 16, marginTop: -Spacing.two },
  headerButton: { fontSize: 17, paddingHorizontal: Platform.OS === 'web' ? 16 : 0 },
  scope: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: -Spacing.one },
  scopeText: { flexShrink: 1, fontSize: 13, lineHeight: 18 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18 },
  pillText: { flexShrink: 1 },
  section: { fontSize: 13, lineHeight: 18, fontWeight: '400', textTransform: 'uppercase', letterSpacing: 0.2, paddingHorizontal: 16, marginTop: Spacing.three },
  field: { gap: Spacing.one },
  text: { fontSize: 17, paddingVertical: 12, paddingHorizontal: Spacing.three, borderRadius: 10 },
  checkButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: Spacing.three },
  checkText: { color: '#ffffff', fontSize: 17, fontWeight: '600' },
  disclaimer: { textAlign: 'center' },
});
