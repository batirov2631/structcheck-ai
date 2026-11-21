import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { ChoiceChips } from '@/components/choice-chips';
import { DateTimeField } from '@/components/date-time-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { courseLabel, ROLE_LABELS } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { getSpecialty } from '@/profile/specialties';
import { dateToIso, formatDate, isoToDate } from '@/schedule/dates';
import { usePin } from '@/security/pin-context';
import { THEME_LABELS, type ThemePreference } from '@/settings/settings';
import { useSettings } from '@/settings/settings-context';

const THEME_OPTIONS = (Object.keys(THEME_LABELS) as ThemePreference[]).map((value) => ({
  value,
  label: THEME_LABELS[value],
}));

export default function ProfileScreen() {
  const { profile } = useProfile();
  const { hasPin, disablePin } = usePin();
  const { settings, updateSettings } = useSettings();

  if (profile === null) return null;

  function togglePin(next: boolean) {
    if (next) {
      router.push('/pin-setup');
      return;
    }
    Alert.alert('Отключить вход по коду?', 'Приложение будет открываться без кода.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Отключить', style: 'destructive', onPress: () => disablePin() },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      {/* automatic: iOS сама отступает под полупрозрачную шапку и safe area */}
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <ThemedView type="backgroundElement" style={styles.card}>
          <Row label="Роль" value={ROLE_LABELS[profile.role]} />
          <Row label="Специальность" value={getSpecialty(profile.specialtyId).shortName} />
          {profile.role === 'student' && <Row label="Курс" value={courseLabel(profile.course)} />}
        </ThemedView>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/welcome', params: { mode: 'edit' } })}
          style={({ pressed }) => pressed && styles.pressed}>
          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="smallBold">Изменить роль и специальность</ThemedText>
          </ThemedView>
        </Pressable>

        {profile.role === 'student' && (
          <ThemedView type="backgroundElement" style={styles.card}>
            <View style={styles.switchRow}>
              <ThemedText type="smallBold" style={styles.switchLabel}>
                Начало семестра
              </ThemedText>
              <DateTimeField
                mode="date"
                value={isoToDate(settings.semesterStart)}
                displayValue={formatDate(settings.semesterStart)}
                onChange={(d) => updateSettings({ semesterStart: dateToIso(d) })}
                accessibilityLabel="Начало семестра"
              />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              От этой даты считаются номера недель в расписании: её неделя (пн–вс) — неделя № 1.
              Для второго семестра поставьте его первый день.
            </ThemedText>
          </ThemedView>
        )}

        <ThemedView type="backgroundElement" style={styles.card}>
          <ThemedText type="smallBold" style={styles.switchLabel}>
            Тема
          </ThemedText>
          <ChoiceChips
            options={THEME_OPTIONS}
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            stretch
          />
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.card}>
          <View style={styles.switchRow}>
            <ThemedText type="smallBold" style={styles.switchLabel}>
              Вход по коду
            </ThemedText>
            <Switch value={hasPin} onValueChange={togglePin} accessibilityLabel="Вход по коду" />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Код из 4 цифр спрашивается при запуске приложения. Это защита от случайного доступа,
            например если телефон взял кто-то другой, а не банковская безопасность. Не используйте
            код от банковской карты.
          </ThemedText>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 16 },
  pressed: { opacity: 0.6 },
});
