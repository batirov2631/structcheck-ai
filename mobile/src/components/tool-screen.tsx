/**
 * Общие части экранов учебных инструментов школ («Координаты», «Лестница»):
 * пометка «Учебный расчёт по формуле», кнопки «Рассчитать» и «Поделиться PDF»,
 * карточка итога со строками, предупреждение «Предварительный расчёт…», кнопка «Заполнить» в шапке.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { FadeInItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { reportAuthor } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { REPORT_DISCLAIMER } from '@/report/html';
import { alertPdfProblem } from '@/report/pdf-alert';
import { sharePdf } from '@/report/share';
import { TOOL_REPORT_SUBTITLE } from '@/report/tool-report';
import { useSettings } from '@/settings/settings-context';

/** Пометка под заголовком: расчёт учебный, по формуле, а не по нормам. */
export function ToolBadge({ formula }: { formula: string }) {
  const theme = useTheme();
  return (
    <View style={styles.badgeBlock}>
      <View style={[styles.badge, { backgroundColor: theme.backgroundElement }]}>
        <Ionicons name="school-outline" size={15} color={theme.textSecondary} />
        <ThemedText type="smallBold" themeColor="textSecondary" style={styles.badgeText}>
          {TOOL_REPORT_SUBTITLE}
        </ThemedText>
      </View>
      <ThemedView type="backgroundElement" style={styles.formula}>
        <ThemedText type="small">{formula}</ThemedText>
      </ThemedView>
    </View>
  );
}

/** «Заполнить» в шапке экрана (как у «Стальной балки»). */
export function FillButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Примеры" hitSlop={10} onPress={onPress}>
      <Text style={[styles.headerButton, { color: theme.tint }]}>Заполнить</Text>
    </Pressable>
  );
}

export function CalcButton({ onPress }: { onPress: () => void }) {
  const theme = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} style={[styles.calcButton, { backgroundColor: theme.primary }]}>
      <ThemedText type="smallBold" style={styles.calcButtonText}>
        Рассчитать
      </ThemedText>
    </PressableScale>
  );
}

/** Итог: заголовок крупно, ниже строки «название — значение». */
export function ResultCard({ title, tone = 'info', children }: { title: string; tone?: 'info' | 'warn'; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <FadeInItem>
      <ThemedView type="backgroundElement" style={[styles.result, { borderColor: tone === 'warn' ? theme.danger : theme.tint }]}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          Итог
        </ThemedText>
        <ThemedText style={styles.resultTitle} selectable>
          {title}
        </ThemedText>
        {children}
      </ThemedView>
    </FadeInItem>
  );
}

export function ResultRow({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'ok' | 'fail' }) {
  const theme = useTheme();
  const color = tone === 'ok' ? theme.success : tone === 'fail' ? theme.danger : theme.text;
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
        {label}
      </ThemedText>
      <View style={styles.rowValue}>
        <ThemedText type="smallBold" style={[styles.value, { color }]} selectable>
          {value}
        </ThemedText>
        {sub ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.sub}>
            {sub}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

/** Предупреждение в карточке итога. */
export function WarningLine({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.warning, { backgroundColor: theme.warningSoft }]}>
      <Ionicons name="warning" size={16} color={theme.warningText} />
      <ThemedText type="small" style={[styles.flexShrink, { color: theme.warningText }]}>
        {text}
      </ThemedText>
    </View>
  );
}

/** «Поделиться PDF»: имя автора в шапке — только ФИО или имя. */
export function PdfButton({ build }: { build: (author: string | undefined) => { html: string; fileName: string } }) {
  const theme = useTheme();
  const { settings } = useSettings();
  const { identity } = useIdentity();
  const [busy, setBusy] = useState(false);

  async function share() {
    const { html, fileName } = build(reportAuthor(settings.fullName, identity));
    setBusy(true);
    const shared = await sharePdf(html, fileName);
    setBusy(false);
    if (!shared.ok) alertPdfProblem('PDF', shared);
  }

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel="Поделиться PDF-отчётом"
      disabled={busy}
      onPress={share}
      style={[styles.outlineButton, { borderColor: theme.tint, backgroundColor: theme.backgroundElement }]}>
      {busy ? <ActivityIndicator color={theme.tint} /> : <Ionicons name="share-outline" size={20} color={theme.tint} />}
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {busy ? 'Готовлю PDF…' : 'Поделиться PDF'}
      </ThemedText>
    </PressableScale>
  );
}

export function Notes({ notes }: { notes: readonly string[] }) {
  return (
    <>
      {notes.map((n) => (
        <ThemedText key={n} type="small" themeColor="textSecondary">
          {n}
        </ThemedText>
      ))}
      <ThemedText type="small" themeColor="textSecondary" style={styles.disclaimer}>
        {REPORT_DISCLAIMER}
      </ThemedText>
    </>
  );
}

export const toolStyles = StyleSheet.create({
  content: { padding: Spacing.four, gap: Spacing.three },
  container: { flex: 1 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  badgeBlock: { gap: Spacing.two },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: Spacing.three - 2,
    borderRadius: 999,
  },
  badgeText: { fontSize: 13, lineHeight: 17 },
  formula: { padding: Spacing.three, borderRadius: 14 },
  headerButton: { fontSize: 17 },
  calcButton: { paddingVertical: Spacing.three, borderRadius: 14, alignItems: 'center' },
  calcButtonText: { color: '#ffffff', fontSize: 17 },
  result: { padding: Spacing.three, borderRadius: 14, borderWidth: 1, gap: Spacing.two },
  resultTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  rowValue: { alignItems: 'flex-end', flexShrink: 1 },
  value: { fontSize: 16, textAlign: 'right' },
  sub: { fontSize: 13, lineHeight: 17, textAlign: 'right' },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: Spacing.two, borderRadius: 10 },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 2,
    borderRadius: 14,
    borderWidth: 1,
  },
  disclaimer: { fontStyle: 'italic' },
});
