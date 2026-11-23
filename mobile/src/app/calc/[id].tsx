import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { FadeInItem, PressableScale } from '@/components/motion';
import { StepsBlock } from '@/components/steps-block';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { formatOutput, initialInputs, runCalculator, type RunResult } from '@/calculators/engine';
import { findCalculator } from '@/calculators/registry';
import type { CalculatorDef, FieldDef } from '@/calculators/types';
import { useServerAddress } from '@/chat/use-server-address';
import { applyExtraction, photoRequestFields, supportsPhoto, type PhotoStatus } from '@/photo/apply';
import { extractFromPhoto } from '@/photo/client';
import { pickPhoto } from '@/photo/pick';
import { courseLabel, groupName } from '@/profile/profile';
import { reportName } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { useProfile } from '@/profile/profile-context';
import { buildReportHtml, reportFileName } from '@/report/html';
import { sharePdf } from '@/report/share';
import { useSettings } from '@/settings/settings-context';

/**
 * Общий экран калькулятора: поля по описанию; результат — только по кнопке «Рассчитать».
 * Если поменять поле, старый результат скрывается. «Заполнить по фото» подставляет
 * распознанные значения с пометкой «проверьте», но не считает — считает код по кнопке.
 */
export default function CalculatorScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const calc = id ? findCalculator(id) : undefined;

  if (!calc) {
    return (
      <ThemedView style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText>Расчёт не найден.</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }
  // key — чтобы при переходе к другому калькулятору поля начинались заново.
  return <Calculator key={calc.id} calc={calc} />;
}

type PhotoNotice = { tone: 'info' | 'error'; text: string } | null;

function Calculator({ calc }: { calc: CalculatorDef }) {
  const theme = useTheme();
  const address = useServerAddress();
  const [inputs, setInputs] = useState<Record<string, string>>(() => initialInputs(calc));
  const [result, setResult] = useState<RunResult | null>(null);
  const [photoStatus, setPhotoStatus] = useState<Record<string, PhotoStatus>>({});
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<PhotoNotice>(null);
  const [calculatedInputs, setCalculatedInputs] = useState<Record<string, string>>({});
  const [pdfBusy, setPdfBusy] = useState(false);
  const { settings } = useSettings();
  const { profile } = useProfile();
  const { identity } = useIdentity();
  const withPhoto = supportsPhoto(calc);

  function setValue(key: string, value: string) {
    setInputs((s) => ({ ...s, [key]: value }));
    // Поле поменяли — старый результат уже неверный, пометка «с фото» снимается.
    setResult(null);
    setPhotoStatus((s) => {
      const { [key]: _removed, ...rest } = s;
      return rest;
    });
  }

  function calculate() {
    const r = runCalculator(calc, inputs);
    setResult(r);
    // Снимок ввода для отчёта: какие значения и какие из них — с фото, на момент расчёта.
    setCalculatedInputs({ ...inputs });
    if (r.values) haptic.success();
    else haptic.error();
  }

  async function sharePdfReport() {
    if (!result?.values || !result.steps) return;
    const now = new Date();
    // ФИО из профиля; если его не заполнили — имя.
    const fullName = reportName(settings.fullName, identity);
    const author =
      fullName && profile
        ? [fullName, groupName(profile), profile.role === 'student' ? courseLabel(profile.course) : null]
            .filter(Boolean)
            .join(' · ')
        : undefined;
    const html = buildReportHtml({
      calc,
      inputs: calculatedInputs,
      fromPhoto: Object.keys(photoStatus).filter((k) => photoStatus[k] === 'filled'),
      values: result.values,
      steps: result.steps,
      date: now,
      author,
    });
    setPdfBusy(true);
    const shared = await sharePdf(html, reportFileName(calc, now));
    setPdfBusy(false);
    if (!shared.ok) Alert.alert('PDF', shared.message);
  }

  async function fillFromPhoto(source: 'camera' | 'library') {
    if (!address.ok) {
      setPhotoNotice({ tone: 'error', text: address.message });
      return;
    }
    setPhotoNotice(null);
    const photo = await pickPhoto(source);
    if (!photo.ok) {
      if (!photo.cancelled) setPhotoNotice({ tone: 'error', text: photo.message });
      return;
    }

    setPhotoBusy(true);
    const outcome = await extractFromPhoto(address.url, {
      imageBase64: photo.base64,
      mimeType: photo.mimeType,
      calcId: calc.id,
      calcTitle: calc.title,
      fields: photoRequestFields(calc),
    });
    setPhotoBusy(false);

    if (!outcome.ok) {
      haptic.error();
      setPhotoNotice({ tone: 'error', text: outcome.message });
      return;
    }
    const applied = applyExtraction(calc, outcome.fields);
    setInputs((s) => ({ ...s, ...applied.values }));
    setPhotoStatus(applied.status);
    setResult(null);

    const total = photoRequestFields(calc).length;
    if (applied.filledCount === 0) {
      haptic.error();
      setPhotoNotice({ tone: 'error', text: 'Не удалось уверенно распознать значения. Введите их вручную или попробуйте другое фото.' });
    } else {
      haptic.success();
      setPhotoNotice({
        tone: 'info',
        text: `Распознано полей: ${applied.filledCount} из ${total}. Проверьте значения и нажмите «Рассчитать».`,
      });
    }
  }

  function askPhotoSource() {
    Alert.alert('Заполнить по фото', 'Сфотографируйте эскиз или условие задачи с подписанными размерами и нагрузками.', [
      { text: 'Камера', onPress: () => fillFromPhoto('camera') },
      { text: 'Галерея', onPress: () => fillFromPhoto('library') },
      { text: 'Отмена', style: 'cancel' },
    ]);
  }

  const showErrors = result !== null && result.values === null;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: calc.title }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}>
        <ThemedText type="smallBold" style={styles.title}>
          {calc.title}
        </ThemedText>
        {calc.formula && (
          <ThemedView type="backgroundElement" style={styles.formula}>
            <ThemedText type="small">{calc.formula}</ThemedText>
          </ThemedView>
        )}

        {withPhoto && (
          <View style={styles.photoBlock}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Заполнить по фото"
              disabled={photoBusy}
              onPress={askPhotoSource}
              style={[styles.photoButton, { borderColor: theme.tint, backgroundColor: theme.backgroundElement }]}>
              {photoBusy ? (
                <ActivityIndicator color={theme.tint} />
              ) : (
                <Ionicons name="camera-outline" size={20} color={theme.tint} />
              )}
              <ThemedText type="smallBold" style={{ color: theme.tint }}>
                {photoBusy ? 'Распознаю фото…' : 'Заполнить по фото'}
              </ThemedText>
            </PressableScale>
            <ThemedText type="small" themeColor="textSecondary" style={styles.photoHint}>
              Не фотографируйте документы с личными данными: фото уходит в Google Gemini.
            </ThemedText>
            {photoNotice && (
              <ThemedText
                type="small"
                style={{ color: photoNotice.tone === 'error' ? theme.danger : theme.accent }}>
                {photoNotice.text}
              </ThemedText>
            )}
          </View>
        )}

        {calc.fields.map((field) => (
          <Field
            key={field.key}
            field={field}
            value={inputs[field.key] ?? ''}
            error={showErrors ? result?.fieldErrors[field.key] : undefined}
            photo={photoStatus[field.key]}
            onChange={(v) => setValue(field.key, v)}
          />
        ))}

        <PressableScale
          accessibilityRole="button"
          onPress={calculate}
          style={[styles.calcButton, { backgroundColor: theme.primary }]}>
          <ThemedText type="smallBold" style={styles.calcButtonText}>
            Рассчитать
          </ThemedText>
        </PressableScale>

        {result && (
          <FadeInItem>
            <ThemedView type="backgroundElement" style={[styles.result, { borderColor: theme.tint }]}>
              <ThemedText type="smallBold" style={styles.resultTitle}>
                Результат
              </ThemedText>
              {result.values ? (
                calc.outputs.map((out) => (
                  <View key={out.key} style={styles.resultRow}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                      {out.label}
                    </ThemedText>
                    <ThemedText type="smallBold" style={styles.resultValue} selectable>
                      {formatOutput(out, result.values![out.key])}
                    </ThemedText>
                  </View>
                ))
              ) : (
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {result.error ?? 'Исправьте поля, отмеченные красным, и нажмите «Рассчитать» ещё раз.'}
                </ThemedText>
              )}
            </ThemedView>
          </FadeInItem>
        )}

        {result?.steps && <StepsBlock steps={result.steps} />}

        {/* Кнопка видна только при актуальном результате: поменяли поле — результат и кнопка скрываются. */}
        {result?.values && (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Поделиться PDF-отчётом"
            disabled={pdfBusy}
            onPress={sharePdfReport}
            style={[styles.photoButton, { borderColor: theme.tint, backgroundColor: theme.backgroundElement }]}>
            {pdfBusy ? (
              <ActivityIndicator color={theme.tint} />
            ) : (
              <Ionicons name="share-outline" size={20} color={theme.tint} />
            )}
            <ThemedText type="smallBold" style={{ color: theme.tint }}>
              {pdfBusy ? 'Готовлю PDF…' : 'Поделиться PDF'}
            </ThemedText>
          </PressableScale>
        )}

        {calc.notes?.map((n) => (
          <ThemedText key={n} type="small" themeColor="textSecondary">
            {n}
          </ThemedText>
        ))}
        <ThemedText type="small" themeColor="textSecondary" style={styles.disclaimer}>
          Предварительный расчёт, не заменяет проверку инженером.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function Field({
  field,
  value,
  error,
  photo,
  onChange,
}: {
  field: FieldDef;
  value: string;
  error?: string;
  /** Пометка распознавания по фото. */
  photo?: PhotoStatus;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();

  if (field.kind === 'choice') {
    return (
      <View style={styles.field}>
        <ThemedText type="small" themeColor="textSecondary">
          {field.label}
        </ThemedText>
        <ChoiceChips options={field.options} value={value} onChange={onChange} />
      </View>
    );
  }

  const allowsMinus = field.range === 'any';
  const border = error
    ? { borderColor: theme.danger, borderWidth: 1 }
    : photo === 'filled'
      ? { borderColor: theme.accent, borderWidth: 2 }
      : null;

  return (
    <View style={styles.field}>
      <ThemedText type="small" themeColor="textSecondary">
        {field.label}
      </ThemedText>
      <View style={[styles.inputRow, { backgroundColor: theme.backgroundElement }, border]}>
        <TextInput
          accessibilityLabel={field.unit ? `${field.label}, ${field.unit}` : field.label}
          accessibilityHint={photo === 'filled' ? 'Распознано по фото, проверьте значение' : undefined}
          style={[styles.input, { color: theme.text }]}
          value={value}
          onChangeText={onChange}
          // На iPhone в decimal-pad нет минуса — для полей, где он нужен, обычная цифровая клавиатура.
          keyboardType={allowsMinus ? 'numbers-and-punctuation' : 'decimal-pad'}
          placeholder="0"
          placeholderTextColor={theme.textSecondary}
          returnKeyType="done"
        />
        {field.unit && (
          <ThemedText type="smallBold" themeColor="textSecondary">
            {field.unit}
          </ThemedText>
        )}
      </View>
      {error ? (
        <ThemedText type="small" style={{ color: theme.danger }}>
          {error}
        </ThemedText>
      ) : photo === 'filled' ? (
        <View style={styles.photoMark}>
          <Ionicons name="camera" size={13} color={theme.accent} />
          <ThemedText type="small" style={{ color: theme.accent }}>
            распознано по фото — проверьте
          </ThemedText>
        </View>
      ) : photo === 'unsure' ? (
        <ThemedText type="small" style={{ color: theme.accent }}>
          не удалось уверенно распознать — введите вручную
        </ThemedText>
      ) : (
        field.hint && (
          <ThemedText type="small" themeColor="textSecondary">
            {field.hint}
          </ThemedText>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  title: { fontSize: 20, lineHeight: 28 },
  formula: { padding: Spacing.three, borderRadius: 12 },
  photoBlock: { gap: Spacing.one + 2 },
  photoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    borderRadius: 12,
    borderWidth: 1,
  },
  photoHint: { fontSize: 12, lineHeight: 16 },
  photoMark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  field: { gap: Spacing.one },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  input: { flex: 1, fontSize: 18, paddingVertical: Spacing.three },
  calcButton: { paddingVertical: Spacing.three, borderRadius: 12, alignItems: 'center' },
  calcButtonText: { color: '#ffffff', fontSize: 17 },
  result: { padding: Spacing.three, borderRadius: 12, borderWidth: 1, gap: Spacing.two },
  resultTitle: { fontSize: 16 },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  resultValue: { fontSize: 17 },
  flex: { flex: 1 },
  disclaimer: { fontStyle: 'italic' },
});
