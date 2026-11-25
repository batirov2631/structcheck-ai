import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { checkHealth, normalizeServerUrl } from '@/chat/client';
import { useServerAddress } from '@/chat/use-server-address';
import { ChoiceChips } from '@/components/choice-chips';
import { DateTimeField } from '@/components/date-time-field';
import { AvatarView } from '@/components/avatar-view';
import { SectionHeader } from '@/components/section-header';
import { TabScreenScroll } from '@/components/tab-screen-scroll';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { findGroup } from '@/profile/groups';
import { useIdentity } from '@/profile/identity-context';
import { courseLabel, profileSummary, ROLE_LABELS } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { dateToIso, formatDate, isoToDate } from '@/schedule/dates';
import { usePin } from '@/security/pin-context';
import { FULL_NAME_MAX, THEME_LABELS, type ThemePreference } from '@/settings/settings';
import { useSettings } from '@/settings/settings-context';

import { appAlert } from '@/components/app-alert';
const THEME_OPTIONS = (Object.keys(THEME_LABELS) as ThemePreference[]).map((value) => ({
  value,
  label: THEME_LABELS[value],
}));

export default function ProfileScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const { identity } = useIdentity();
  const { hasPin, disablePin } = usePin();
  const { settings, updateSettings } = useSettings();

  if (profile === null) return null;
  const group = findGroup(profile.groupId);

  function togglePin(next: boolean) {
    if (next) {
      router.push('/pin-setup');
      return;
    }
    appAlert('Отключить вход по коду?', 'Приложение будет открываться без кода.', [
      { text: 'Отмена', style: 'cancel' },
      { text: 'Отключить', style: 'destructive', onPress: () => disablePin() },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      <TabScreenScroll
        contentContainerStyle={styles.content}
        header={
          // Тёмно-синяя шапка: аватар, крупно имя, под ним «ИДМП · 2 курс» и школа с ролью.
          <SectionHeader section="profile">
            <View
              style={styles.header}
              accessible
              accessibilityLabel={[identity?.name, profileSummary(profile)].filter(Boolean).join(', ')}>
              <View style={styles.avatarRing}>
                <AvatarView avatar={identity?.avatar ?? null} name={identity?.name ?? ''} size={64} />
              </View>
              <View style={styles.headerText}>
                <ThemedText type="title" style={styles.headerWhite} numberOfLines={1} adjustsFontSizeToFit>
                  {identity?.name ?? 'Профиль'}
                </ThemedText>
                <ThemedText type="smallBold" style={styles.headerWhite} numberOfLines={1}>
                  {group?.name ?? profile.groupId}
                  {profile.role === 'student' ? ` · ${courseLabel(profile.course)}` : ''}
                </ThemedText>
                <ThemedText type="small" style={[styles.headerWhite, styles.headerDim]}>
                  {[group?.school?.name, ROLE_LABELS[profile.role]].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
            </View>
          </SectionHeader>
        }>

        <ActionRow label="Изменить имя" onPress={() => router.push({ pathname: '/name', params: { mode: 'edit' } })} />
        <ActionRow label="Сменить аватар" onPress={() => router.push({ pathname: '/avatar', params: { mode: 'edit' } })} />

        <FullNameCard />

        <ActionRow
          label="Сменить группу"
          onPress={() => router.push({ pathname: '/school', params: { mode: 'group' } })}
        />
        <ActionRow
          label="Сменить роль"
          hint="Заново: роль, школа, группа и курс"
          onPress={() => router.push({ pathname: '/welcome', params: { mode: 'edit' } })}
        />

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
            <View style={[styles.switchRow, styles.separated, { borderTopColor: theme.border }]}>
              <ThemedText type="smallBold" style={styles.switchLabel}>
                Поменять чётность недель
              </ThemedText>
              <Switch
                value={settings.paritySwapped}
                onValueChange={(paritySwapped) => updateSettings({ paritySwapped })}
                accessibilityLabel="Поменять чётность недель"
              />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Включите, если номер недели совпадает с порталом вуза, а «чётная / нечётная» — наоборот.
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

        {/* PIN хранится в Связке ключей iPhone (SecureStore) — в браузере её нет, поэтому в веб-версии скрыт. */}
        {Platform.OS !== 'web' && (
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
        )}

        <DeveloperSection />
      </TabScreenScroll>
    </ThemedView>
  );
}

/** Необязательное ФИО для PDF-отчётов. Только на телефоне и в PDF — на сервер не уходит. */
function FullNameCard() {
  const theme = useTheme();
  const { settings, updateSettings } = useSettings();
  const [draft, setDraft] = useState(settings.fullName);

  function save() {
    const value = draft.trim().slice(0, FULL_NAME_MAX);
    if (value !== settings.fullName) updateSettings({ fullName: value });
  }

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold" style={styles.switchLabel}>
        ФИО для отчётов
      </ThemedText>
      <TextInput
        style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
        value={draft}
        onChangeText={setDraft}
        onEndEditing={save}
        onSubmitEditing={save}
        placeholder="Иванов Иван Иванович"
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="words"
        autoCorrect={false}
        textContentType="name"
        maxLength={FULL_NAME_MAX}
        returnKeyType="done"
        accessibilityLabel="ФИО для отчётов, необязательно"
      />
      <ThemedText type="small" themeColor="textSecondary">
        Необязательно. Выводится в PDF-отчёте вместе с группой и курсом; если поле пустое — в отчёт
        попадает имя. Хранится только на телефоне, на сервер и в ИИ не отправляется.
      </ThemedText>
    </ThemedView>
  );
}

/** Свёрнутый раздел внизу профиля: настройки сервера ИИ-чата (нужны только при запуске с ноутбука). */
function DeveloperSection() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.devSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        hitSlop={8}
        style={styles.devHeader}>
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={16} color={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          Для разработчика
        </ThemedText>
      </Pressable>
      {open && <ServerCard />}
    </View>
  );
}

const SERVER_MODE_OPTIONS = [
  { value: 'auto' as const, label: 'Авто' },
  { value: 'manual' as const, label: 'Вручную' },
];

/** Адрес локального сервера ИИ-чата: «Авто» (по адресу Expo) или «Вручную», и проверка связи. */
function ServerCard() {
  const theme = useTheme();
  const { settings, updateSettings } = useSettings();
  const address = useServerAddress();
  const [draft, setDraft] = useState(settings.serverUrl);
  const [status, setStatus] = useState<{ tone: 'ok' | 'warn' | 'error'; text: string } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const isAuto = settings.serverMode === 'auto';

  function setMode(mode: 'auto' | 'manual') {
    setStatus(null);
    updateSettings({ serverMode: mode });
  }

  async function check() {
    let url: string;
    if (isAuto) {
      if (!address.ok) {
        setStatus({ tone: 'error', text: address.message });
        return;
      }
      url = address.url;
    } else {
      const normalized = normalizeServerUrl(draft);
      if (!normalized.ok) {
        setStatus({ tone: 'error', text: normalized.error });
        return;
      }
      url = normalized.url;
      setDraft(url);
      updateSettings({ serverUrl: url });
    }
    setIsChecking(true);
    setStatus(null);
    const health = await checkHealth(url);
    setIsChecking(false);
    if (!health.ok) setStatus({ tone: 'error', text: health.message });
    else if (!health.hasKey) {
      setStatus({
        tone: 'warn',
        text: `Сервер работает (модель ${health.model}), но ключ Gemini не задан. Впишите GEMINI_API_KEY в server/.env и перезапустите сервер.`,
      });
    } else setStatus({ tone: 'ok', text: `✓ Сервер работает. Модель: ${health.model}` });
  }

  const statusColor =
    status?.tone === 'ok' ? theme.success : status?.tone === 'warn' ? theme.tint : theme.danger;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold" style={styles.switchLabel}>
        Сервер ИИ-чата
      </ThemedText>
      <ChoiceChips options={SERVER_MODE_OPTIONS} value={settings.serverMode} onChange={setMode} stretch />
      {Platform.OS === 'web' && (
        <ActionRow
          label="Код доступа к ИИ"
          hint={settings.accessCode ? 'Задан. Нажмите, чтобы сменить или удалить.' : 'Не задан — ИИ не отвечает. Расчёты и нормы работают.'}
          onPress={() => router.push({ pathname: '/access-code', params: { mode: 'edit' } })}
        />
      )}

      {isAuto ? (
        address.ok ? (
          <ThemedText type="small">
            Адрес найден автоматически: <ThemedText type="smallBold">{address.url}</ThemedText>
          </ThemedText>
        ) : (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {address.message}
          </ThemedText>
        )
      ) : (
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
          value={draft}
          onChangeText={setDraft}
          placeholder="http://192.168.1.34:8787"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
          onSubmitEditing={check}
        />
      )}

      <Pressable
        accessibilityRole="button"
        disabled={isChecking}
        onPress={check}
        style={({ pressed }) => [styles.checkButton, { backgroundColor: theme.primary }, (pressed || isChecking) && styles.pressed]}>
        {isChecking && <ActivityIndicator color="#ffffff" />}
        <ThemedText type="smallBold" style={styles.white}>
          {isChecking ? 'Проверяю…' : isAuto ? 'Проверить связь' : 'Сохранить и проверить связь'}
        </ThemedText>
      </Pressable>
      {status && (
        <ThemedText type="small" style={{ color: statusColor }}>
          {status.text}
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        {isAuto
          ? '«Авто»: IP ноутбука берётся из адреса, с которого Expo Go открыл приложение, порт 8787. Работает при запуске npm run dev без --tunnel.'
          : 'Адрес печатает сервер при запуске (строки [server]). Или на ноутбуке: ipconfig → «IPv4-адрес», порт 8787.'}
      </ThemedText>
    </ThemedView>
  );
}

function ActionRow({ label, hint, onPress }: { label: string; hint?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">{label}</ThemedText>
        {hint && (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        )}
      </ThemedView>
    </Pressable>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.four, gap: Spacing.three },
  card: { padding: Spacing.three, borderRadius: 14, gap: Spacing.two },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatarRing: { borderWidth: 2, borderColor: '#FFFFFF', borderRadius: 34 },
  headerWhite: { color: '#FFFFFF' },
  headerDim: { opacity: 0.85 },
  headerText: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 22, lineHeight: 28 },
  separated: {
    marginTop: Spacing.one,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  devSection: { gap: Spacing.two, marginTop: Spacing.two },
  devHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, alignSelf: 'flex-start' },
  input: {
    fontSize: 16,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: 10,
  },
  checkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: 10,
  },
  white: { color: '#ffffff' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchLabel: { fontSize: 16 },
  pressed: { opacity: 0.6 },
});
