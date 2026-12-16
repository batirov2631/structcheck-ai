/**
 * «Фото в PDF»: снимаем или берём из галереи страницы, правим и собираем один PDF.
 * Всё делается на телефоне, без интернета. Исключение — «Распознать текст»: фото страницы уходит
 * через сервер на ноутбуке в Gemini. Черновик живёт, пока открыт экран.
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { HeaderBackButton } from '@/components/header-back-button';
import { WebOnlyInApp } from '@/components/web-only-in-app';
import { PressableScale } from '@/components/motion';
import { CropEditor } from '@/components/scan/crop-editor';
import { PdfSettingsSheet } from '@/components/scan/pdf-settings-sheet';
import { TextSheet } from '@/components/scan/text-sheet';
import { useServerAddress } from '@/chat/use-server-address';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { alertPdfProblem } from '@/report/pdf-alert';
import { errorText } from '@/report/pdf-pipeline';
import { logPdfProblem, sharePdfFile } from '@/report/share';
import {
  addPages,
  defaultScanName,
  formatBytes,
  MAX_PAGES,
  movePage,
  removePage,
  rotateCropCw,
  rotateCw,
  scanFileName,
  type CropRect,
  type ScanPage,
} from '@/scan/pages';
import { recognizeText } from '@/scan/ocr-client';
import { nextPageOrientation, SETTING_LABELS } from '@/scan/layout';
import { buildScanPdf, pickPages, prepareOcrImage, renderPage, renderRotatedOnly } from '@/scan/process';
import { usePdfSettings } from '@/scan/use-pdf-settings';
import { goBackOr } from '@/navigation/safe-nav';

import { appAlert } from '@/components/app-alert';
/** Высота строки страницы — по ней считаем, куда перетащили. */
const ROW_HEIGHT = 112;
/** Запасной срок: если iOS не сообщила, что окно «Настройки PDF» закрылось, — собираем всё равно. */
const SHEET_CLOSE_FALLBACK_MS = 1200;
const ROW_GAP = Spacing.two;

/** В веб-версии «Фото в PDF» скрыт: страницы хранятся файлами на телефоне, фильтр «Документ» — Skia. */
export default function ScanScreen() {
  if (Platform.OS === 'web') return <WebOnlyInApp feature="«Фото в PDF»" />;
  return <ScanScreenNative />;
}

function ScanScreenNative() {
  const theme = useTheme();
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [lastSize, setLastSize] = useState<string | null>(null);
  const [cropping, setCropping] = useState<{
    page: ScanPage;
    image: { uri: string; width: number; height: number };
  } | null>(null);
  /** Какая страница открыта в окне текста. */
  const [textPageId, setTextPageId] = useState<string | null>(null);
  /** Предупреждение о личных данных показываем один раз за открытие экрана. */
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const address = useServerAddress();
  const [pdfSettings, setPdfSettings] = usePdfSettings();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const placeholderName = defaultScanName(new Date());
  const hasPages = pages.length > 0;

  function goBack() {
    if (!hasPages) {
      goBackOr(router, '/calc');
      return;
    }
    appAlert('Сбросить скан?', 'Страницы не сохраняются — после выхода их не будет.', [
      { text: 'Остаться', style: 'cancel' },
      { text: 'Сбросить', style: 'destructive', onPress: () => goBackOr(router, '/calc') },
    ]);
  }

  async function add(source: 'camera' | 'library') {
    setBusy('Добавляю фото…');
    const r = await pickPages(source, MAX_PAGES - pages.length);
    setBusy(null);
    if (!r.ok) {
      if (!r.cancelled) appAlert('Фото не добавлено', r.message);
      return;
    }
    setPages((current) => {
      const { pages: next, rejected } = addPages(current, r.pages);
      if (rejected > 0) appAlert('Не больше 30 страниц', `Не поместилось фото: ${rejected}.`);
      return next;
    });
    setLastSize(null);
    haptic.success();
  }

  /** Поменять «рецепт» страницы и пересобрать её картинку. */
  async function edit(id: string, change: (p: ScanPage) => ScanPage) {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    setBusy('Обрабатываю страницу…');
    try {
      const rendered = await renderPage(change(page));
      setPages((current) => current.map((p) => (p.id === id ? rendered : p)));
      setLastSize(null);
    } catch {
      appAlert('Не получилось', 'Не удалось обработать страницу. Попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  }

  function rotate(id: string) {
    haptic.tick();
    edit(id, (p) => ({ ...p, rotation: rotateCw(p.rotation), crop: rotateCropCw(p.crop) }));
  }

  function toggleFilter(id: string) {
    haptic.tick();
    edit(id, (p) => ({ ...p, filter: p.filter === 'document' ? 'none' : 'document' }));
  }

  async function documentForAll() {
    const allDoc = pages.every((p) => p.filter === 'document');
    const filter = allDoc ? 'none' : 'document';
    setBusy(allDoc ? 'Возвращаю цвет…' : 'Делаю «Документ» для всех…');
    try {
      const next: ScanPage[] = [];
      for (const p of pages) next.push(p.filter === filter ? p : await renderPage({ ...p, filter }));
      setPages(next);
      setLastSize(null);
      haptic.success();
    } catch {
      appAlert('Не получилось', 'Не удалось обработать страницы. Попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  }

  async function openCrop(page: ScanPage) {
    setBusy('Открываю обрезку…');
    try {
      const image = await renderRotatedOnly(page);
      setCropping({ page, image });
    } catch {
      appAlert('Не получилось', 'Не удалось открыть фото.');
    } finally {
      setBusy(null);
    }
  }

  function finishCrop(crop: CropRect | null) {
    const target = cropping?.page;
    setCropping(null);
    if (target) edit(target.id, (p) => ({ ...p, crop }));
  }

  /** «Распознать текст»: уже есть — показать; нет — спросить про личные данные и отправить. */
  function openText(page: ScanPage) {
    if (page.text !== null) {
      setTextPageId(page.id);
      return;
    }
    if (privacyAccepted) {
      runOcr(page);
      return;
    }
    appAlert(
      'Распознать текст?',
      'Фото страницы уйдёт через сервер на ноутбуке в Google Gemini (нужен запущенный npm run dev). Не распознавайте документы с личными данными.',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Распознать',
          onPress: () => {
            setPrivacyAccepted(true);
            runOcr(page);
          },
        },
      ],
    );
  }

  async function runOcr(page: ScanPage) {
    if (!address.ok) {
      appAlert('Сервер ИИ не найден', address.message);
      return;
    }
    setTextPageId(null);
    setBusy('Распознаю текст… (до минуты)');
    try {
      const photo = await prepareOcrImage(page);
      const outcome = await recognizeText(address.url, photo);
      if (!outcome.ok) {
        haptic.error();
        appAlert('Текст не распознан', outcome.message);
        return;
      }
      haptic.success();
      setPages((current) => current.map((p) => (p.id === page.id ? { ...p, text: outcome.text } : p)));
      setTextPageId(page.id);
    } catch {
      appAlert('Текст не распознан', 'Не удалось подготовить фото. Попробуйте ещё раз.');
    } finally {
      setBusy(null);
    }
  }

  function closeText(result: { text: string; textInPdf: boolean }) {
    const id = textPageId;
    setTextPageId(null);
    if (!id) return;
    setPages((current) => current.map((p) => (p.id === id ? { ...p, ...result } : p)));
    setLastSize(null);
  }

  function askRemove(page: ScanPage, index: number) {
    appAlert(`Удалить страницу ${index + 1}?`, undefined, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: () => {
          setPages((current) => removePage(current, page.id));
          setLastSize(null);
        },
      },
    ]);
  }

  function move(from: number, to: number) {
    if (from === to) return;
    haptic.tick();
    setPages((current) => movePage(current, from, to));
    setLastSize(null);
  }

  /** Своя ориентация листа у страницы: Авто → Вертикальная → Альбомная. */
  function cycleOrientation(id: string) {
    haptic.tick();
    setPages((current) => current.map((p) => (p.id === id ? { ...p, orientation: nextPageOrientation(p.orientation) } : p)));
    setLastSize(null);
  }

  /**
   * «Собрать и поделиться»: сначала закрываем окно настроек и ждём, пока iOS его уберёт (onDismiss).
   * Иначе iPhone молча не показывает «Поделиться» поверх уезжающего окна — «ничего не происходит».
   */
  const buildRequested = useRef(false);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function requestBuild() {
    buildRequested.current = true;
    setSettingsOpen(false);
    setBusy('Собираю PDF…');
    fallbackTimer.current = setTimeout(startBuild, SHEET_CLOSE_FALLBACK_MS);
  }
  function startBuild() {
    if (!buildRequested.current) return;
    buildRequested.current = false;
    if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    fallbackTimer.current = null;
    buildAndShare();
  }

  async function buildAndShare() {
    setBusy('Собираю PDF…');
    let pdf: { uri: string; bytes: number };
    try {
      pdf = await buildScanPdf(pages, pdfSettings, scanFileName(name, new Date()), (done, total) =>
        setBusy(done < total ? `Собираю PDF… ${done + 1} из ${total}` : 'Сохраняю PDF…'),
      );
    } catch (e) {
      logPdfProblem('scan-build', e);
      setBusy(null);
      alertPdfProblem('PDF не создан', {
        message: 'Попробуйте ещё раз, выберите качество поменьше или уберите часть страниц.',
        detail: `scan-build: ${errorText(e)}`,
      });
      return;
    }
    setLastSize(formatBytes(pdf.bytes));
    setBusy(null);
    const shared = await sharePdfFile(pdf.uri);
    if (!shared.ok) alertPdfProblem('Не получилось поделиться', shared);
  }

  const textPage = textPageId ? pages.find((p) => p.id === textPageId) : undefined;
  const allDocument = hasPages && pages.every((p) => p.filter === 'document');

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderBackButton onPress={goBack} />,
          // Есть страницы — свайп от края не закрывает экран, только «Назад» с вопросом.
          gestureEnabled: !hasPages,
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={styles.field}>
          <ThemedText type="smallBold">Название файла</ThemedText>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={placeholderName}
            placeholderTextColor={theme.textSecondary}
            maxLength={80}
            returnKeyType="done"
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          />
        </View>

        <View style={styles.row}>
          <ActionButton icon="camera-outline" label="Камера" onPress={() => add('camera')} disabled={!!busy} />
          <ActionButton icon="images-outline" label="Галерея" onPress={() => add('library')} disabled={!!busy} />
        </View>

        <ThemedText type="small" themeColor="textSecondary">
          Страниц: {pages.length} из {MAX_PAGES}. Порядок: удерживайте страницу и перетащите или нажмите ↑ ↓.
        </ThemedText>

        {hasPages && (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: allDocument }}
            disabled={!!busy}
            onPress={documentForAll}
            style={[styles.allDoc, { backgroundColor: theme.backgroundElement }]}>
            <Ionicons name={allDocument ? 'checkbox' : 'square-outline'} size={22} color={theme.tint} />
            <ThemedText type="small">«Документ» для всех: ч/б, белая бумага, чёткий текст</ThemedText>
          </Pressable>
        )}

        <View style={{ gap: ROW_GAP }}>
          {pages.map((p, i) => (
            <PageRow
              key={p.id}
              page={p}
              index={i}
              count={pages.length}
              disabled={!!busy}
              onMove={move}
              onRotate={() => rotate(p.id)}
              onCrop={() => openCrop(p)}
              onFilter={() => toggleFilter(p.id)}
              onText={() => openText(p)}
              onOrientation={() => cycleOrientation(p.id)}
              onRemove={() => askRemove(p, i)}
            />
          ))}
        </View>

        {!hasPages && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            Снимите страницы камерой или выберите несколько фото из галереи. Получится один PDF —
            каждый снимок на своём листе.
          </ThemedText>
        )}

        {hasPages && (
          <PressableScale
            accessibilityRole="button"
            disabled={!!busy}
            onPress={() => setSettingsOpen(true)}
            style={[styles.primary, { backgroundColor: theme.tint, opacity: busy ? 0.5 : 1 }]}>
            <Ionicons name="share-outline" size={20} color="#ffffff" />
            <ThemedText type="smallBold" style={styles.primaryText}>
              Собрать PDF…
            </ThemedText>
          </PressableScale>
        )}

        {lastSize && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            Размер PDF: {lastSize}
          </ThemedText>
        )}
      </ScrollView>

      {busy && (
        <View style={styles.busy} pointerEvents="auto">
          <View style={[styles.busyBox, { backgroundColor: theme.background }]}>
            <ActivityIndicator />
            <ThemedText type="small">{busy}</ThemedText>
          </View>
        </View>
      )}

      <CropEditor
        visible={cropping !== null}
        image={cropping?.image ?? null}
        initial={cropping?.page.crop ?? null}
        onCancel={() => setCropping(null)}
        onDone={finishCrop}
      />

      {hasPages && (
        <PdfSettingsSheet
          visible={settingsOpen}
          onDismiss={startBuild}
          pages={pages}
          settings={pdfSettings}
          onChange={setPdfSettings}
          onCancel={() => setSettingsOpen(false)}
          onBuild={requestBuild}
        />
      )}

      {textPage && (
        <TextSheet
          key={textPage.id}
          pageNumber={pages.indexOf(textPage) + 1}
          text={textPage.text ?? ''}
          textInPdf={textPage.textInPdf}
          onClose={closeText}
          onRetry={() => runOcr(textPage)}
        />
      )}
    </ThemedView>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, { backgroundColor: theme.backgroundElement, opacity: disabled ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={24} color={theme.tint} />
      <ThemedText type="smallBold">{label}</ThemedText>
    </PressableScale>
  );
}

interface PageRowProps {
  page: ScanPage;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (from: number, to: number) => void;
  onRotate: () => void;
  onCrop: () => void;
  onFilter: () => void;
  onText: () => void;
  onOrientation: () => void;
  onRemove: () => void;
}

function PageRow({
  page,
  index,
  count,
  disabled,
  onMove,
  onRotate,
  onCrop,
  onFilter,
  onText,
  onOrientation,
  onRemove,
}: PageRowProps) {
  const theme = useTheme();
  const dragY = useSharedValue(0);
  const dragging = useSharedValue(0);

  // Удержание ~0,3 с — строка «поднимается» и едет за пальцем; отпустили — встаёт на новое место.
  const drag = Gesture.Pan()
    .runOnJS(true)
    .enabled(!disabled && count > 1)
    .activateAfterLongPress(300)
    .onStart(() => {
      dragging.set(1);
      haptic.tick();
    })
    .onUpdate((e) => dragY.set(e.translationY))
    .onFinalize(() => {
      const shift = Math.round(dragY.get() / (ROW_HEIGHT + ROW_GAP));
      dragging.set(0);
      dragY.set(0);
      if (shift !== 0) onMove(index, Math.max(0, Math.min(count - 1, index + shift)));
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.get() }, { scale: dragging.get() ? 1.03 : 1 }],
    zIndex: dragging.get() ? 10 : 0,
    shadowOpacity: dragging.get() ? 0.25 : 0,
  }));

  return (
    <GestureDetector gesture={drag}>
      <Animated.View style={[styles.pageRow, { backgroundColor: theme.backgroundElement }, style]}>
        <Image
          source={{ uri: page.renderedUri }}
          style={styles.thumb}
          resizeMode="contain"
          accessibilityLabel={`Миниатюра страницы ${index + 1}`}
        />
        <View style={styles.pageBody}>
          <View style={styles.pageHeader}>
            <ThemedText type="smallBold">Страница {index + 1}</ThemedText>
            {page.filter === 'document' && (
              <ThemedText type="small" themeColor="textSecondary">
                · Документ
              </ThemedText>
            )}
            {page.textInPdf && (
              <ThemedText type="small" themeColor="textSecondary">
                · Текст в PDF
              </ThemedText>
            )}
          </View>
          <View style={styles.tools}>
            <Tool icon="refresh-outline" label="Повернуть" onPress={onRotate} disabled={disabled} />
            <Tool icon="crop-outline" label="Обрезать" onPress={onCrop} disabled={disabled} />
            <Tool
              icon={page.filter === 'document' ? 'document-text' : 'document-text-outline'}
              label="Фильтр «Документ»"
              onPress={onFilter}
              disabled={disabled}
            />
            <Tool
              icon={page.text !== null ? 'text' : 'text-outline'}
              label={page.text !== null ? 'Распознанный текст' : 'Распознать текст'}
              onPress={onText}
              disabled={disabled}
            />
            <Tool icon="trash-outline" label="Удалить" onPress={onRemove} disabled={disabled} danger />
          </View>
          <View style={styles.tools}>
            <Tool icon="arrow-up" label="Выше" onPress={() => onMove(index, index - 1)} disabled={disabled || index === 0} />
            <Tool
              icon="arrow-down"
              label="Ниже"
              onPress={() => onMove(index, index + 1)}
              disabled={disabled || index === count - 1}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Лист: ${SETTING_LABELS.orientation[page.orientation]}. Нажмите, чтобы сменить`}
              disabled={disabled}
              onPress={onOrientation}
              hitSlop={6}
              style={({ pressed }) => [
                styles.sheetChip,
                { backgroundColor: page.orientation === 'auto' ? theme.backgroundSelected : theme.primary },
                (pressed || disabled) && styles.dim,
              ]}>
              <ThemedText
                type="small"
                style={[styles.sheetChipText, page.orientation !== 'auto' && { color: '#ffffff' }]}>
                Лист: {SETTING_LABELS.orientation[page.orientation]}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

function Tool({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled: boolean;
  danger?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.tool, (pressed || disabled) && styles.dim]}>
      <Ionicons name={icon} size={22} color={danger ? theme.danger : theme.tint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  field: { gap: Spacing.one },
  input: { fontSize: 16, paddingHorizontal: Spacing.three, paddingVertical: 12, borderRadius: 14 },
  row: { flexDirection: 'row', gap: Spacing.two },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.three,
    borderRadius: 14,
  },
  allDoc: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.three, borderRadius: 14 },
  pageRow: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.two,
    borderRadius: 14,
    shadowColor: '#000',
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  thumb: { width: 72, height: ROW_HEIGHT - Spacing.two * 2, borderRadius: 6, backgroundColor: '#ffffff' },
  pageBody: { flex: 1, justifyContent: 'space-between' },
  pageHeader: { flexDirection: 'row', gap: Spacing.one, alignItems: 'center' },
  tools: { flexDirection: 'row', gap: Spacing.three },
  tool: { padding: 2 },
  sheetChip: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999, justifyContent: 'center' },
  sheetChipText: { fontSize: 12, lineHeight: 16 },
  dim: { opacity: 0.35 },
  empty: { textAlign: 'center', marginTop: Spacing.four },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: 14,
    borderRadius: 14,
  },
  primaryText: { color: '#ffffff', fontSize: 16 },
  center: { textAlign: 'center' },
  busy: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  busyBox: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', padding: Spacing.three, borderRadius: 14 },
});
