/**
 * Настройки PDF «Фото в PDF» — последние использованные, хранятся на телефоне (AsyncStorage).
 * Ключ с префиксом structcheck. — его очищает «Сбросить все данные».
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { DEFAULT_PDF_SETTINGS, parsePdfSettings, type PdfSettings } from './layout';

const STORAGE_KEY = 'structcheck.scanPdfSettings';

export function usePdfSettings(): [PdfSettings, (next: PdfSettings) => void] {
  const [settings, setSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (alive && raw) setSettings(parsePdfSettings(JSON.parse(raw)));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  function save(next: PdfSettings) {
    setSettings(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }

  return [settings, save];
}
