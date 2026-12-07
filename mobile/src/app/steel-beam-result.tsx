/**
 * Результат проверки стальной балки: итог, ✅/❌ и процент по изгибу, срезу, прогибу,
 * ход расчёта с номерами пунктов, пометки и PDF. Считает код (core/beam/steelBeam) — заново из введённых данных.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { FadeInItem, PressableScale } from '@/components/motion';
import { SourceChips, SourceSheet } from '@/components/source-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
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
import { checkRows, statusIcon, verdictText, type CheckRow } from '@/steel/summary';

import { appAlert } from '@/components/app-alert';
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
    if (!shared.ok) appAlert('PDF', shared.message);
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: 'Результат' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View>
          <ThemedText type="smallBold" style={styles.title}>
            {form.designation.trim() || 'Стальная балка'} · {form.grade}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            L = {form.values.L} м · qEd = {form.values.qEd} кН/м · fy = {result.fy ?? '—'} Н/мм²
            {result.sectionClass ? ` · класс ${result.sectionClass}` : ''}
          </ThemedText>
        </View>

        <FadeInItem>
          <ThemedView type="backgroundElement" style={[styles.verdict, { borderColor: verdictColor }]}>
            <Ionicons
              name={result.verdict === 'ok' ? 'checkmark-circle' : result.verdict === 'fail' ? 'close-circle' : 'alert-circle'}
              size={28}
              color={verdictColor}
            />
            <View style={styles.flex}>
              <ThemedText type="smallBold" style={[styles.verdictText, { color: verdictColor }]}>
                {verdictText(result)}
              </ThemedText>
              {result.reasons.map((r) => (
                <ThemedText key={r} type="small">
                  {r}
                </ThemedText>
              ))}
            </View>
          </ThemedView>
        </FadeInItem>

        {warnings.map((w) => (
          <ThemedView key={w} type="backgroundElement" style={[styles.warning, { borderColor: theme.accent }]}>
            <Ionicons name="warning-outline" size={18} color={theme.accentText} />
            <ThemedText type="small" style={[styles.flex, { color: theme.accentText }]}>
              {w}
            </ThemedText>
          </ThemedView>
        ))}

        <View style={styles.rows}>
          {rows.map((row, i) => (
            <FadeInItem key={row.key} index={i + 1}>
              <CheckCard row={row} />
            </FadeInItem>
          ))}
        </View>

        {!explanation && (
          <PressableScale
            accessibilityRole="button"
            disabled={explaining}
            onPress={explain}
            style={[styles.pdf, { borderColor: theme.chat, backgroundColor: theme.chatSoft }]}>
            {explaining ? <ActivityIndicator color={theme.chatText} /> : <Ionicons name="sparkles" size={20} color={theme.chatText} />}
            <ThemedText type="smallBold" style={{ color: theme.chatText, flexShrink: 1 }}>
              {explaining ? explainWaitText : 'Объяснить с ИИ'}
            </ThemedText>
          </PressableScale>
        )}
        {explainError && (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {explainError}
          </ThemedText>
        )}
        {explanation && (
          <FadeInItem>
            <ThemedView type="backgroundElement" style={[styles.explain, { borderColor: theme.chat }]}>
              <View style={styles.checkHead}>
                <Ionicons name="sparkles" size={16} color={theme.chatText} />
                <ThemedText type="smallBold" style={[styles.flex, { color: theme.chatText }]}>
                  Объяснение ИИ
                </ThemedText>
              </View>
              <ThemedText selectable>{plainFormulas(explanation.answer)}</ThemedText>
              <ThemedText type="small" style={[styles.italic, { color: theme.chatText }]}>
                {explanation.disclaimer}
              </ThemedText>
              <SourceChips sources={explanation.sources} onOpen={setOpenSource} />
            </ThemedView>
          </FadeInItem>
        )}

        <PressableScale
          accessibilityRole="button"
          onPress={askInChat}
          style={[styles.pdf, { borderColor: theme.chat, backgroundColor: theme.backgroundElement }]}>
          <Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.chatText} />
          <ThemedText type="smallBold" style={{ color: theme.chatText }}>
            Задать вопрос по этому расчёту
          </ThemedText>
        </PressableScale>

        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Поделиться PDF-отчётом"
          disabled={pdfBusy}
          onPress={sharePdfReport}
          style={[styles.pdf, { borderColor: theme.tint, backgroundColor: theme.backgroundElement }]}>
          {pdfBusy ? <ActivityIndicator color={theme.tint} /> : <Ionicons name="share-outline" size={20} color={theme.tint} />}
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {pdfBusy ? 'Готовлю PDF…' : 'PDF-отчёт'}
          </ThemedText>
        </PressableScale>

        <ThemedText type="smallBold" style={styles.section}>
          Ход расчёта
        </ThemedText>
        {result.steps.map((s, i) => (
          <ThemedView key={`${s.title}-${i}`} type="backgroundElement" style={[styles.step, { borderColor: theme.border }]}>
            <View style={styles.stepHead}>
              <View style={[styles.stepN, { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" style={styles.stepNText}>
                  {i + 1}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={styles.flex}>
                {s.title}
              </ThemedText>
            </View>
            <ThemedText type="small" selectable>
              {s.text}
            </ThemedText>
            <ThemedText type="small" style={[styles.ref, { color: theme.normsText }]} selectable>
              {s.ref}
            </ThemedText>
          </ThemedView>
        ))}

        <ThemedText type="smallBold" style={styles.section}>
          Пометки
        </ThemedText>
        {result.notes
          .filter((n) => n !== REPORT_DISCLAIMER)
          .map((n) => (
            <ThemedText key={n} type="small" themeColor="textSecondary">
              • {n}
            </ThemedText>
          ))}

        <ThemedView type="backgroundElement" style={[styles.disclaimer, { borderColor: theme.accent }]}>
          <ThemedText type="smallBold" style={{ color: theme.accentText }}>
            {REPORT_DISCLAIMER}
          </ThemedText>
        </ThemedView>
      </ScrollView>
      <SourceSheet source={openSource} onClose={() => setOpenSource(null)} />
    </ThemedView>
  );
}

function CheckCard({ row }: { row: CheckRow }) {
  const theme = useTheme();
  const color = row.status === 'ok' ? theme.success : row.status === 'fail' ? theme.danger : theme.textSecondary;
  const width = row.percent === null ? 0 : Math.min(row.percent, 100);
  return (
    <ThemedView
      type="backgroundElement"
      style={[styles.check, { borderColor: theme.border }]}
      accessible
      accessibilityLabel={`${row.title}: ${row.status === 'ok' ? 'проходит' : row.status === 'fail' ? 'не проходит' : 'не проверено'}${row.percent === null ? '' : `, ${row.percent} процентов`}`}>
      <View style={styles.checkHead}>
        <ThemedText style={styles.icon}>{statusIcon(row.status)}</ThemedText>
        <ThemedText type="smallBold" style={styles.flex}>
          {row.title}
        </ThemedText>
        <ThemedText type="smallBold" style={[styles.percent, { color }]}>
          {row.percent === null ? '—' : `${row.percent} %`}
        </ThemedText>
      </View>
      {row.percent !== null && (
        <View style={[styles.bar, { backgroundColor: theme.backgroundSelected }]}>
          <View style={[styles.barFill, { width: `${width}%`, backgroundColor: color }]} />
        </View>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {row.detail}
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  title: { fontSize: 20, lineHeight: 28 },
  flex: { flex: 1 },
  verdict: { flexDirection: 'row', gap: Spacing.three, padding: Spacing.three, borderRadius: Radius.md, borderWidth: 2 },
  verdictText: { fontSize: 17 },
  rows: { gap: Spacing.two },
  explain: { padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1.5, gap: Spacing.two },
  italic: { fontStyle: 'italic' },
  warning: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1 },
  check: { padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1, gap: 6 },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  icon: { fontSize: 20 },
  percent: { fontSize: 18 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  pdf: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    borderRadius: 14,
    borderWidth: 1,
  },
  section: { fontSize: 16, marginTop: Spacing.two },
  step: { padding: Spacing.three, borderRadius: Radius.md, borderWidth: 1, gap: 6 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepN: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stepNText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16 },
  ref: { fontSize: 12, lineHeight: 16 },
  disclaimer: { padding: Spacing.three, borderRadius: Radius.sm, borderWidth: 1.5 },
});
