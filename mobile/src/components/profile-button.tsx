/**
 * Аватарка в правом углу крупного заголовка вкладки (как в App Store): открывает «Профиль».
 * Бейдж-шестерёнка внизу справа подсказывает, что здесь настройки; область касания — 44×44.
 * Один раз после входа рядом появляется облачко «Здесь профиль и настройки» (tips/profile-tip.ts).
 */

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AvatarView } from '@/components/avatar-view';
import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { useIdentity } from '@/profile/identity-context';
import { markProfileTipShown, useProfileTipShown } from '@/tips/profile-tip';

/** Минимальная область касания по правилам Apple. */
const TOUCH = 44;
/** Пауза перед облачком: сначала уходит заставка и открывается вкладка. */
const TIP_DELAY_MS = 1200;
const TIP_WIDTH = 236;

export function ProfileButton({ size = 36 }: { size?: number }) {
  const theme = useTheme();
  const { identity } = useIdentity();
  const focused = useIsFocused();
  const tipShown = useProfileTipShown();
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const badge = Math.round(size * 0.44);

  // Облачко — только на открытой вкладке, когда подсказку ещё не показывали.
  const wantTip = focused && tipShown === false;
  useEffect(() => {
    if (!wantTip) {
      setAnchor(null);
      return;
    }
    const t = setTimeout(() => {
      ref.current?.measureInWindow((x, y, w, h) => {
        if (w > 0) setAnchor({ x, y, w, h });
      });
    }, TIP_DELAY_MS);
    return () => clearTimeout(t);
  }, [wantTip]);

  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel="Профиль и настройки"
        onPress={() => router.push('/profile')}
        // 44×44 при аватарке 36: лишнее «съедают» отрицательные поля — шапка не становится выше.
        style={({ pressed }) => [
          styles.button,
          { width: Math.max(TOUCH, size), height: Math.max(TOUCH, size), margin: -(Math.max(TOUCH, size) - size) / 2 },
          pressed && styles.pressed,
        ]}>
        <View>
          <AvatarView avatar={identity?.avatar ?? null} name={identity?.name ?? ''} size={size} />
          <View
            style={[
              styles.badge,
              { width: badge, height: badge, borderRadius: badge / 2, backgroundColor: theme.tint, right: -badge / 4, bottom: -badge / 4 },
            ]}>
            <Ionicons name="settings-sharp" size={badge * 0.62} color="#FFFFFF" />
          </View>
        </View>
      </Pressable>
      {wantTip && anchor && <ProfileTip anchor={anchor} onClose={markProfileTipShown} />}
    </>
  );
}

/** Облачко со стрелкой к аватарке: «Здесь профиль и настройки» и «Понятно». */
function ProfileTip({ anchor, onClose }: { anchor: { x: number; y: number; w: number; h: number }; onClose: () => void }) {
  const theme = useTheme();
  // В тёмной теме облачко светлее фона, иначе сливается с ним.
  const bubble = useColorScheme() === 'dark' ? '#3A3A3C' : theme.backgroundElement;
  const { width } = useWindowDimensions();
  const centerX = anchor.x + anchor.w / 2;
  // Облачко прижато к правому краю аватарки, но не выходит за экран.
  const left = Math.max(Spacing.three, Math.min(anchor.x + anchor.w + 4 - TIP_WIDTH, width - TIP_WIDTH - Spacing.three));
  const arrowLeft = Math.min(Math.max(centerX - left - 9, 16), TIP_WIDTH - 34);
  const top = anchor.y + anchor.h + 10;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Закрыть подсказку" style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} />
      <View accessibilityRole="alert" style={[styles.tip, { top, left, backgroundColor: bubble }]}>
        <View style={[styles.arrow, { left: arrowLeft, borderBottomColor: bubble }]} />
        <View style={styles.tipRow}>
          <Ionicons name="person-circle" size={22} color={theme.tint} />
          <ThemedText type="smallBold" style={styles.tipText}>
            Здесь профиль и настройки
          </ThemedText>
        </View>
        <PressableScale accessibilityRole="button" onPress={onClose} style={[styles.ok, { backgroundColor: theme.tint }]}>
          <ThemedText type="smallBold" style={styles.okText}>
            Понятно
          </ThemedText>
        </PressableScale>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  badge: { position: 'absolute', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.25)' },
  tip: {
    position: 'absolute',
    width: TIP_WIDTH,
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  arrow: {
    position: 'absolute',
    top: -9,
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tipText: { flexShrink: 1, fontSize: 16 },
  ok: { alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 18, borderRadius: 999 },
  okText: { color: '#FFFFFF' },
});
