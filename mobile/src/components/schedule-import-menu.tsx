/**
 * «Импорт» расписания на вкладке «Неделя» (2026-12-16): строка списка + нижнее меню
 * «Фото или скриншот» / «Текст» / «Отмена». Фото уходит на сервер (/api/schedule) → экран проверки.
 * Ничего не сохраняется до «Сохранить» на экране проверки.
 * Пока ИИ читает фото — окно с превью и «сканирующей» линией (components/scan-progress.tsx).
 */

import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';

import { ActionSheet } from '@/components/action-sheet';
import { appAlert } from '@/components/app-alert';
import { ListRow } from '@/components/ios-list';
import { ScanProgress } from '@/components/scan-progress';
import { TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { useServerAddress } from '@/chat/use-server-address';
import { pickPhoto } from '@/photo/pick';
import { importSchedule, setPendingImport } from '@/schedule/import-client';

export const IMPORT_PRIVACY_NOTE = 'Фото или текст уходит в Google Gemini. Не отправляйте личные данные';

/** Строка «Импорт» для ListSection (ListSection ждёт ListRow — поэтому меню рядом, в ImportSheet). */
export function useScheduleImport() {
  const theme = useTheme();
  const address = useServerAddress();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanUri, setScanUri] = useState<string | null>(null);
  // Номер текущего распознавания: после «Отмена» ответ старого запроса не используется.
  const run = useRef(0);

  async function fromPhoto(source: 'camera' | 'library') {
    if (!address.ok) {
      appAlert('Сервер ИИ не найден', address.message);
      return;
    }
    const photo = await pickPhoto(source);
    if (!photo.ok) {
      if (!photo.cancelled) appAlert('Фото', photo.message);
      return;
    }
    const id = ++run.current;
    setBusy(true);
    setScanUri(`data:${photo.mimeType};base64,${photo.base64}`);
    const outcome = await importSchedule(address.url, { imageBase64: photo.base64, mimeType: photo.mimeType });
    if (id !== run.current) return; // нажали «Отмена»
    setBusy(false);
    setScanUri(null);
    if (!outcome.ok) {
      haptic.error();
      appAlert('Не получилось', outcome.message);
      return;
    }
    haptic.success();
    setPendingImport(outcome.drafts);
    router.push('/schedule-import');
  }

  function askPhoto() {
    // Веб-версия: сразу выбор файла (в нём на iPhone есть «Снять фото»).
    if (Platform.OS === 'web') {
      fromPhoto('library');
      return;
    }
    appAlert('Фото или скриншот', 'Сфотографируйте расписание или выберите скриншот. ' + IMPORT_PRIVACY_NOTE + '.', [
      { text: 'Камера', onPress: () => fromPhoto('camera') },
      { text: 'Галерея', onPress: () => fromPhoto('library') },
      { text: 'Отмена', style: 'cancel' },
    ]);
  }

  const row = (
    <ListRow
      key="import"
      icon="sparkles"
      color={TileColors.purple}
      title={busy ? 'Распознаю расписание…' : 'Импорт'}
      subtitle={busy ? 'Обычно 10–30 секунд' : 'С фото, скриншота или текста — ИИ'}
      onPress={busy ? undefined : () => setOpen(true)}
      right={busy ? <ActivityIndicator color={theme.tint} /> : undefined}
    />
  );

  function cancelScan() {
    run.current++;
    setBusy(false);
    setScanUri(null);
  }

  const sheet = (
    <>
    <ScanProgress uri={scanUri} onCancel={cancelScan} />
    <ActionSheet
      visible={open}
      onClose={() => setOpen(false)}
      groups={[
        {
          title: IMPORT_PRIVACY_NOTE,
          items: [
            { key: 'photo', title: 'Фото или скриншот', caption: 'Камера или галерея', onPress: askPhoto },
            { key: 'text', title: 'Текст', caption: 'Вставить скопированное расписание', onPress: () => router.push('/schedule-import-text') },
          ],
        },
      ]}
    />
    </>
  );

  return { row, sheet };
}
