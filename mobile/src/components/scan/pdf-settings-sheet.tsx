/**
 * «Настройки PDF» перед сборкой: лист, ориентация, размещение, поля, качество, номера страниц.
 * Сверху — миниатюра первого листа, внизу — примерный размер файла и кнопка «Собрать и поделиться».
 * Выбор сохраняется на телефоне как последний использованный.
 */

import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ChoiceChips } from '@/components/choice-chips';
import { PagePreview } from '@/components/scan/page-preview';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { layoutPage, SETTING_LABELS, type PdfSettings } from '@/scan/layout';
import { formatBytes, PDF_LIMIT_BYTES, type ScanPage } from '@/scan/pages';
import { estimateScanPdf } from '@/scan/process';

function options<T extends string>(labels: Record<T, string>, order: readonly T[]) {
  return order.map((value) => ({ value, label: labels[value] }));
}

const SHEETS = options(SETTING_LABELS.sheet, ['A4', 'A3', 'A5']);
const ORIENTATIONS = options(SETTING_LABELS.orientation, ['portrait', 'landscape', 'auto']);
const FITS = options(SETTING_LABELS.fit, ['fit', 'full', 'fill']);
const MARGINS = options(SETTING_LABELS.margin, ['none', 'narrow', 'normal']);
const QUALITIES = options(SETTING_LABELS.quality, ['high', 'medium', 'small']);

interface PdfSettingsSheetProps {
  visible: boolean;
  /** iOS: окно полностью закрылось — теперь можно открывать «Поделиться». */
  onDismiss?: () => void;
  pages: readonly ScanPage[];
  settings: PdfSettings;
  onChange: (next: PdfSettings) => void;
  onCancel: () => void;
  onBuild: () => void;
}

export function PdfSettingsSheet({ visible, onDismiss, pages, settings, onChange, onCancel, onBuild }: PdfSettingsSheetProps) {
  const theme = useTheme();
  const [estimate, setEstimate] = useState<number | null>(null);

  // Размер пересчитываем после каждого изменения (с небольшой паузой, чтобы не считать на каждое касание).
  useEffect(() => {
    if (!visible) return; // окно закрыто — не тратим силы на оценку
    let alive = true;
    setEstimate(null);
    const timer = setTimeout(() => {
      estimateScanPdf(pages, settings)
        .then((bytes) => alive && setEstimate(bytes))
        .catch(() => {});
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [pages, settings, visible]);

  function set<K extends keyof PdfSettings>(key: K, value: PdfSettings[K]) {
    onChange({ ...settings, [key]: value });
  }

  const first = pages[0];
  const layout = first ? layoutPage(settings, first.orientation, first.renderedWidth, first.renderedHeight) : null;
  const tooBig = estimate !== null && estimate > PDF_LIMIT_BYTES;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCancel} onDismiss={onDismiss}>
      <ThemedView style={styles.root}>
        <SafeAreaView style={styles.root} edges={['bottom']}>
          <View style={styles.toolbar}>
            <Pressable accessibilityRole="button" onPress={onCancel} hitSlop={10}>
              <ThemedText style={{ color: theme.tint }}>Отмена</ThemedText>
            </Pressable>
            <ThemedText type="smallBold" style={styles.title}>
              Настройки PDF
            </ThemedText>
            <View style={styles.placeholder} />
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {first && layout && (
              <View style={[styles.previewBox, { backgroundColor: theme.backgroundElement }]}>
                <PagePreview
                  uri={first.renderedUri}
                  layout={layout}
                  pageNumber={settings.pageNumbers ? 1 : null}
                  maxWidth={220}
                  maxHeight={220}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Первая страница · {settings.sheet}, {layout.orientation === 'portrait' ? 'вертикальный' : 'альбомный'} лист
                </ThemedText>
              </View>
            )}

            <Section title="Размер листа">
              <ChoiceChips options={SHEETS} value={settings.sheet} onChange={(v) => set('sheet', v)} stretch />
            </Section>
            <Section
              title="Ориентация"
              hint="«Авто» — для каждой страницы отдельно: широкое фото → альбомный лист. У страницы можно выбрать свою кнопкой «Лист»."
            >
              <ChoiceChips options={ORIENTATIONS} value={settings.orientation} onChange={(v) => set('orientation', v)} stretch />
            </Section>
            <Section
              title="Размещение"
              hint="«Вписать» — фото целиком с полями. «Во весь лист» — фото целиком и как можно крупнее, без полей. «Заполнить» — лист целиком, лишнее по краям фото обрезается."
            >
              <ChoiceChips options={FITS} value={settings.fit} onChange={(v) => set('fit', v)} stretch />
            </Section>
            <Section title="Поля" hint={settings.fit === 'fit' ? undefined : 'Поля действуют только при размещении «Вписать».'}>
              <ChoiceChips options={MARGINS} value={settings.margin} onChange={(v) => set('margin', v)} />
            </Section>
            <Section title="Качество">
              <ChoiceChips options={QUALITIES} value={settings.quality} onChange={(v) => set('quality', v)} />
            </Section>
            <View style={styles.switchRow}>
              <ThemedText type="smallBold" style={styles.flex}>
                Номера страниц внизу
              </ThemedText>
              <Switch
                value={settings.pageNumbers}
                onValueChange={(v) => {
                  haptic.light();
                  set('pageNumbers', v);
                }}
                accessibilityLabel="Номера страниц внизу"
              />
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <View style={styles.estimateRow}>
              {estimate === null ? (
                <>
                  <ActivityIndicator size="small" />
                  <ThemedText type="small" themeColor="textSecondary">
                    Считаю размер…
                  </ThemedText>
                </>
              ) : (
                <ThemedText type="small" themeColor={tooBig ? 'danger' : 'textSecondary'}>
                  Примерный размер PDF: {formatBytes(estimate)} · страниц с фото: {pages.length}
                  {tooBig ? '. Больше 14 МБ — может не уйти почтой; выберите «Маленький файл».' : ''}
                </ThemedText>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={onBuild}
              style={({ pressed }) => [styles.build, { backgroundColor: theme.tint }, pressed && styles.pressed]}>
              <ThemedText type="smallBold" style={styles.buildText}>
                Собрать и поделиться
              </ThemedText>
            </Pressable>
          </View>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {children}
      {hint && (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  title: { fontSize: 17 },
  placeholder: { width: 60 },
  content: { padding: Spacing.three, gap: Spacing.four },
  previewBox: { alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: 14 },
  section: { gap: Spacing.two },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  footer: { padding: Spacing.three, gap: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  estimateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 20 },
  build: { alignItems: 'center', paddingVertical: 14, borderRadius: 14 },
  buildText: { color: '#ffffff', fontSize: 16 },
  pressed: { opacity: 0.7 },
});
