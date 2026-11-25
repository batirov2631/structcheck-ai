/**
 * Окно с кнопками, которое работает и в веб-версии.
 * В React Native Web `Alert.alert` — пустая функция: окна «Камера / Галерея», «Пример из НТП»,
 * подтверждения удаления в браузере просто не появлялись. appAlert принимает те же параметры:
 *  - на телефоне — обычный Alert.alert;
 *  - в браузере — своё окно (AlertHost в корневом _layout).
 */

import { useSyncExternalStore } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, View, type AlertButton } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface PendingAlert {
  title: string;
  message?: string;
  buttons: AlertButton[];
}

let current: PendingAlert | null = null;
const listeners = new Set<() => void>();

function set(next: PendingAlert | null) {
  current = next;
  for (const l of listeners) l();
}

/** Как Alert.alert(title, message, buttons). Без кнопок — одна кнопка «OK». */
export function appAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  set({ title, message, buttons: buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }] });
}

/** Для тестов и для AlertHost. */
export function getPendingAlert(): PendingAlert | null {
  return current;
}

/** Нажатие кнопки: окно закрывается, затем выполняется действие кнопки. */
export function pressAlertButton(index: number): void {
  const button = current?.buttons[index];
  set(null);
  button?.onPress?.();
}

/** Окно для веб-версии; на телефоне ничего не рисует. */
export function AlertHost() {
  const theme = useTheme();
  const alert = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getPendingAlert,
    getPendingAlert,
  );
  if (Platform.OS !== 'web' || !alert) return null;

  const cancelIndex = alert.buttons.findIndex((b) => b.style === 'cancel');
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => pressAlertButton(cancelIndex >= 0 ? cancelIndex : 0)}>
      <View style={styles.backdrop}>
        <ThemedView type="backgroundElement" style={styles.box} accessibilityRole="alert">
          <ThemedText type="smallBold" style={styles.title}>
            {alert.title}
          </ThemedText>
          {alert.message ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
              {alert.message}
            </ThemedText>
          ) : null}
          <View style={styles.buttons}>
            {alert.buttons.map((b, i) => (
              <Pressable
                key={`${b.text}-${i}`}
                accessibilityRole="button"
                onPress={() => pressAlertButton(i)}
                style={({ pressed }) => [styles.button, { borderColor: theme.border }, pressed && styles.pressed]}>
                <ThemedText
                  type={b.style === 'cancel' ? 'small' : 'smallBold'}
                  style={{ color: b.style === 'destructive' ? theme.danger : theme.tint, textAlign: 'center' }}>
                  {b.text ?? 'OK'}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </ThemedView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(11, 37, 69, 0.45)', alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  box: { width: '100%', maxWidth: 360, borderRadius: Radius.xl, paddingTop: Spacing.four, overflow: 'hidden' },
  title: { fontSize: 17, textAlign: 'center', paddingHorizontal: Spacing.four },
  message: { textAlign: 'center', paddingHorizontal: Spacing.four, marginTop: Spacing.two },
  buttons: { marginTop: Spacing.three },
  button: { paddingVertical: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.6 },
});
