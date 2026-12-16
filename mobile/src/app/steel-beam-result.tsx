/**
 * Результат проверки стальной балки: итог, ✅/❌ и процент по изгибу, срезу, прогибу,
 * ход расчёта с номерами пунктов, пометки и PDF. Считает код (core/beam/steelBeam) — заново из введённых данных.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { ListRow, ListSection } from '@/components/ios-list';
import { FadeInItem } from '@/components/motion';
import { GrowBar, Reveal, useCountUp } from '@/components/reveal';
import { haptic } from '@/hooks/haptics';
import { barWidth, verdictHaptic } from '@/motion/timing';
import { SourceChips, SourceSheet } from '@/components/source-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, TileColors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { attachCalc } from '@/chat/attached-calc';
import type { ChatSource } from '@/chat/client';
import { plainFormulas } from '@/chat/plain-formulas';
import { useServerAddress } from '@/chat/use-server-address';
import { useAiWaitText } from '@/hooks/use-ai-wait-text';
import { checkSteelBeam, type SteelBeamInput, type SteelBeamResult } from '@/core/beam/steelBeam';
import { groupLabel } from '@/profile/groups';
import { courseLabel, groupName } from '@/profile/profile';
import { reportName } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { useProfile } from '@/profile/profile-context';
import { REPORT_DISCLAIMER } from '@/report/html';
import { sharePdf } from '@/report/share';
import { useSettings } from '@/settings/settings-context';
import { formWarnings, parseSteelForm, type SteelForm } from '@/steel/form';
import { buildExplainPayload, calcChipLabel, calcContextText, requestExplain, type Explanation } from '@/steel/explain';
import { buildSteelReportHtml, steelReportFileName } from '@/steel/report';
import { checkRows, verdictText, type CheckRow } from '@/steel/summary';

import { alertPdfProblem } from '@/report/pdf-alert';
type Computed =
  | { ok: true; form: SteelForm; input: SteelBeamInput; result: SteelBeamResult; fromPhoto: string[] }
  | { ok: false; message: string };

function compute(formParam?: string, photoParam?: string): Computed {
  try {
    const form = JSON.parse(formParam ?? '') as SteelForm;
    const parsed = parseSteelForm(form);
    if (!parsed.ok) return { ok: false, message: 'Не все данные заполнены. Вернитесь и проверьте поля.' };
    const fromPhoto = JSON.parse(photoParam ?? '[]') as string[];
    return { ok: true, form, input: parsed.input, result: checkSteelBeam(parsed.input), fromPhoto };
  } catch (e) {
    return { ok: false, message: e instanceof Error && e.message ? e.message : 'Не удалось выполнить расчёт.' };
  }
}

export default function SteelBeamResultScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ form?: string; photo?: string }>();
  const c = useMemo(() => compute(params.form, params.photo), [params.form, params.photo]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const { settings } = useSettings();
  const { profile } = useProfile();
  const { identity } = useIdentity();
  const address = useServerAddress();
  const [explaining, setExplaining] = useState(false);
  const explainWaitText = useAiWaitText(explaining, address.ok ? address.url : null, 'ИИ читает пункты норм…');
  const [explanation, setExplanation] = useState<Explanation | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<ChatSource | null>(null);

  // Итог появился — вибрация: проходит — «успех», не проходит — «предупреждение».
  const verdict = c.ok ? c.result.verdict : null;
  useEffect(() => {
    const h = verdict ? verdictHaptic(verdict) : null;
    if (h) haptic[h]();
  }, [verdict]);

  if (!c.ok) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={{ title: 'Результат' }} />
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
          <ThemedText style={{ color: theme.danger }}>{c.message}</ThemedText>
        </ScrollView>
      </ThemedView>
    );
  }

  const { form, input, result } = c;
  const rows = checkRows(result);
  const warnings = formWarnings(input);
  const verdictColor =
    result.verdict === 'ok' ? theme.success : result.verdict === 'fail' ? theme.danger : theme.accentText;

  /** Данные расчёта для ИИ: без имени и ФИО — только роль и группа. */
  function payload() {
    return buildExplainPayload(form, input, result, {
      role: profile?.role ?? 'student',
      group: profile ? groupLabel(profile.groupId) : 'не указана',
    });
  }

  async function explain() {
    if (!address.ok) {
      setExplainError(address.message);
      return;
    }
    setExplainError(null);
    setExplaining(true);
    const r = await requestExplain(address.url, payload());
    setExplaining(false);
    if (r.ok) setExplanation(r.explanation);
    else setExplainError(r.message);
  }

  /** В ИИ-чат с прикреплённым расчётом (плашка «📎 Расчёт: …», её можно отвязать). */
  function askInChat() {
    const p = payload();
    attachCalc({ label: calcChipLabel(p), context: calcContextText(p) });
    router.navigate('/chat');
  }

  async function sharePdfReport() {
    const now = new Date();
    const fullName = reportName(settings.fullName, identity);
    const author =
      fullName && profile
        ? [fullName, groupName(profile), profile.role === 'student' ? courseLabel(profile.course) : null]
            .filter(Boolean)
            .join(' · ')
        : undefined;
    const html = buildSteelReportHtml({ form, input, result, fromPhoto: c.ok ? c.fromPhoto : [], date: now, author, explanation });
    setPdfBusy(true);
    const shared = await sharePdf(html, steelReportFileName(form.designation, now));
    setPdfBusy(false);
    if (!shared.ok) alertPdfProblem('PDF', shared);
  }

  const verdictIcon =
    result.verdict === 'ok' ? 'checkmark-circle' : result.verdict === 'fail' ? 'close-circle' : 'alert-circle';

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Результат' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <ThemedText style={styles.title}>
            {form.designation.trim() || 'Стальная балка'} · {form.grade}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            L = {form.values.L} м · qEd = {form.values.qEd} кН/м · fy = {result.fy ?? '—'} Н/мм²
            {result.sectionClass ? ` · класс ${result.sectionClass}` : ''}
          </ThemedText>
        </View>

        {/* Итог: значок и вывод цветом «проходит / не проходит»; появляется с лёгким увеличением. */}
        <Reveal dy={0} scaleFrom={0.96} duration={260}>
          <View
            style={[
              styles.card,
              styles.verdict,
              {
                backgroundColor:
                  verdictColor === theme.success ? theme.successSoft : verdictColor === theme.danger ? theme.dangerSoft : theme.backgroundElement,
              },
            ]}>
            <Ionicons name={verdictIcon} size={30} color={verdictColor} />
            <View style={styles.flex}>
              <ThemedText style={[styles.verdictText, { color: verdictColor }]}>{verdictText(result)}</ThemedText>
              {result.reasons.map((r) => (
                <ThemedText key={r} type="small" themeColor="textSecondary">
                  {r}
                </ThemedText>
              ))}
            </View>
          </View>
        </Reveal>

        {/* Крупные цифры: использование по изгибу, срезу, прогибу. */}
        <View style={styles.bigRow}>
          {rows.map((row, i) => (
            <Reveal key={row.key} delay={60 + i * 40} style={styles.bigCell}>
              <BigNumber row={row} />
            </Reveal>
          ))}
        </View>

        {warnings.map((w) => (
          <View key={w} style={[styles.card, styles.warning, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name="warning-outline" size={20} color={theme.danger} />
            <ThemedText type="small" style={styles.flex}>
              {w}
            </ThemedText>
          </View>
        ))}

        <ListSection header="Подробно" description="Использование несущей способности: до 100 % — проходит">
          {rows.map((row) => (
            <ListRow
              key={row.key}
              icon={row.status === 'ok' ? 'checkmark' : row.status === 'fail' ? 'close' : 'remove'}
              color={row.status === 'ok' ? TileColors.green : row.status === 'fail' ? TileColors.red : TileColors.gray}
              title={row.title} subtitle={row.detail} value={row.percent === null ? '—' : `${row.percent} %`} />
          ))}
        </ListSection>

        <ListSection header="Что дальше" description="ИИ объясняет результат, считает только код">
          {!explanation && (
            <ListRow
              key="explain"
              icon="sparkles"
              color={TileColors.purple}
              title={explaining ? explainWaitText : 'Объяснить с ИИ'}
              onPress={explaining ? undefined : explain}
              right={explaining ? <ActivityIndicator color={theme.tint} /> : undefined}
            />
          )}
          <ListRow key="ask" icon="chatbubble-ellipses" color={TileColors.indigo} title="Задать вопрос по этому расчёту" onPress={askInChat} />
          <ListRow
            key="pdf"
            icon="document-text"
            color={TileColors.red}
            title={pdfBusy ? 'Готовлю PDF…' : 'PDF-отчёт'}
            accessibilityLabel="Поделиться PDF-отчётом"
            onPress={pdfBusy ? undefined : sharePdfReport}
            right={pdfBusy ? <ActivityIndicator color={theme.tint} /> : undefined}
          />
        </ListSection>
        {explainError && (
          <ThemedText type="small" style={[styles.pad, { color: theme.danger }]}>
            {explainError}
          </ThemedText>
        )}
        {explanation && (
          <FadeInItem>
            <View style={[styles.card, styles.explain, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.checkHead}>
                <Ionicons name="sparkles" size={16} color={theme.tint} />
                <ThemedText type="smallBold" style={styles.flex}>
                  Объяснение ИИ
                </ThemedText>
              </View>
              <ThemedText selectable>{plainFormulas(explanation.answer)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.italic}>
                {explanation.disclaimer}
              </ThemedText>
              <SourceChips sources={explanation.sources} onOpen={setOpenSource} />
            </View>
          </FadeInItem>
        )}

        <ListSection header="Ход расчёта" description="Формулы и пункты СП РК EN 1993-1-1 по шагам">
          {result.steps.map((st, i) => (
            <View key={`${st.title}-${i}`} style={styles.step}>
              <ThemedText style={[styles.stepN, { color: theme.textSecondary }]}>{i + 1}</ThemedText>
              <View style={styles.stepBody}>
                <ThemedText style={styles.stepTitle}>{st.title}</ThemedText>
                <ThemedText type="small" selectable style={styles.stepText}>
                  {st.text}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.ref} selectable>
                  {st.ref}
                </ThemedText>
              </View>
            </View>
          ))}
        </ListSection>

        <ListSection header="Пометки" description="Допущения и что не проверялось">
          {result.notes
            .filter((n) => n !== REPORT_DISCLAIMER)
            .map((n) => (
              <View key={n} style={styles.note}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.stepText}>
                  {n}
                </ThemedText>
              </View>
            ))}
        </ListSection>

        <View style={[styles.card, styles.disclaimer, { backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="information-circle-outline" size={22} color={theme.text} />
          <ThemedText type="smallBold" style={styles.flex}>
            {REPORT_DISCLAIMER}
          </ThemedText>
        </View>
      </ScrollView>
      <SourceSheet source={openSource} onClose={() => setOpenSource(null)} />
    </ThemedView>
  );
}

/** Крупная цифра проверки: процент цветом «проходит / не проходит», название и полоска. */
function BigNumber({ row }: { row: CheckRow }) {
  const theme = useTheme();
  const color = row.status === 'ok' ? theme.success : row.status === 'fail' ? theme.danger : theme.textSecondary;
  // Полоса заполняется от 0 до значения, число «досчитывается» — 600 мс с замедлением.
  const shown = useCountUp(row.percent ?? 0);
  return (
    <View
      style={[styles.card, styles.big, { backgroundColor: theme.backgroundElement }]}
      accessible
      accessibilityLabel={`${row.title}: ${row.status === 'ok' ? 'проходит' : row.status === 'fail' ? 'не проходит' : 'не проверено'}${row.percent === null ? '' : `, ${row.percent} процентов`}`}>
      <View style={styles.bigHead}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.bigLabel} numberOfLines={1}>
          {row.title}
        </ThemedText>
        <Ionicons
          name={row.status === 'ok' ? 'checkmark-circle' : row.status === 'fail' ? 'close-circle' : 'remove-circle-outline'}
          size={18}
          color={color}
        />
      </View>
      <ThemedText style={[styles.bigValue, { color }]}>
        {row.percent === null ? '—' : shown}
        {row.percent !== null && <ThemedText style={[styles.bigUnit, { color }]}>%</ThemedText>}
      </ThemedText>
      <View style={[styles.bar, { backgroundColor: theme.fill }]}>
        <GrowBar width={barWidth(row.percent)} color={color} style={styles.barFill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six },
  head: { paddingHorizontal: 4, gap: 2 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16 },
  card: { borderRadius: Radius.md, padding: Spacing.three },
  verdict: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  verdictText: { fontSize: 20, lineHeight: 25, fontWeight: '700' },
  bigRow: { flexDirection: 'row', gap: 10 },
  bigCell: { flex: 1 },
  big: { gap: 4, paddingHorizontal: 12 },
  bigHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bigLabel: { flex: 1, fontSize: 13, lineHeight: 18 },
  bigValue: { fontSize: 34, lineHeight: 41, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  bigUnit: { fontSize: 17, fontWeight: '600' },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 4 },
  barFill: { height: 8, borderRadius: 4 },
  warning: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  explain: { gap: Spacing.two },
  italic: { fontStyle: 'italic' },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  step: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  stepN: { width: 20, fontSize: 15, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  stepBody: { flex: 1, gap: 3 },
  stepTitle: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  stepText: { fontSize: 15, lineHeight: 20 },
  ref: { fontSize: 13, lineHeight: 18 },
  note: { paddingHorizontal: 16, paddingVertical: 10 },
  disclaimer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
