/**
 * Миниатюра листа PDF с выбранными настройками. Раскладка — та же функция, что и при сборке
 * (layoutPage), поэтому предпросмотр совпадает с файлом.
 */

import { Image, StyleSheet, Text, View } from 'react-native';

import { NUMBER_FONT_PT, type PageLayout } from '@/scan/layout';

interface PagePreviewProps {
  uri: string;
  layout: PageLayout;
  pageNumber: number | null;
  /** Наибольший размер миниатюры, точки экрана. */
  maxWidth: number;
  maxHeight: number;
}

export function PagePreview({ uri, layout, pageNumber, maxWidth, maxHeight }: PagePreviewProps) {
  const k = Math.min(maxWidth / layout.width, maxHeight / layout.height);
  const r = layout.image;
  const crop = layout.crop;
  // «Заполнить»: показываем всё фото в рамке листа со сдвигом — видна только вырезанная часть.
  const fullW = crop ? (r.w * k) / crop.w : r.w * k;
  const fullH = crop ? (r.h * k) / crop.h : r.h * k;

  return (
    <View
      accessibilityLabel={`Предпросмотр: ${layout.orientation === 'portrait' ? 'вертикальный' : 'альбомный'} лист`}
      style={[styles.sheet, { width: layout.width * k, height: layout.height * k }]}>
      <View style={[styles.clip, { left: r.x * k, top: r.y * k, width: r.w * k, height: r.h * k }]}>
        <Image
          source={{ uri }}
          resizeMode="stretch"
          style={{
            position: 'absolute',
            width: fullW,
            height: fullH,
            left: crop ? -crop.x * fullW : 0,
            top: crop ? -crop.y * fullH : 0,
          }}
        />
      </View>
      {pageNumber !== null && (
        <View style={[styles.numberRow, { bottom: layout.number.bottom * k }]}>
          <Text
            style={[
              styles.number,
              { fontSize: Math.max(5, NUMBER_FONT_PT * k), lineHeight: Math.max(6, NUMBER_FONT_PT * k * 1.2) },
              layout.number.plate && styles.plate,
            ]}>
            {pageNumber}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    backgroundColor: '#ffffff',
    borderRadius: 2,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    overflow: 'hidden',
  },
  clip: { position: 'absolute', overflow: 'hidden' },
  numberRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  number: { color: '#333333' },
  plate: { backgroundColor: 'rgba(255,255,255,0.85)', paddingHorizontal: 2 },
});
