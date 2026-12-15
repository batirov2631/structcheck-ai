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
import { ListRow, ListSection } from '@/components/ios-list';
import { LargeTitleScreen } from '@/components/large-title-screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing, TileColors } from '@/constants/theme';
import { haptic } from '@/hooks/haptics';
import { useTheme } from '@/hooks/use-theme';
import { findGroup } from '@/profile/groups';
import { useIdentity } from '@/profile/identity-context';
import { courseLabel, profileSummary, ROLE_LABELS } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { dateToIso, formatDate, isoToDate } from '@/schedule/dates';
import { usePin } from '@/security/pin-context';
import { FULL_NAME_MAX, THEME_LABELS, type ThemePreference } from '@/settings/settings';
import { useSettings } from '@/settings/settings-context';
import { resetTips, useProfileTipShown } from '@/tips/profile-tip';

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
  const tipShown = useProfileTipShown();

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
    <LargeTitleScreen title="Профиль" withBack withProfile={false} contentContainerStyle={styles.content}>
        {/* Карточка: аватар, имя, «ИДМП · 2 курс», школа и роль. */}
        <ThemedView
          type="backgroundElement"
          style={styles.headerCard}
          accessible
          accessibilityLabel={[identity?.name, profileSummary(profile)].filter(Boolean).join(', ')}>
          <AvatarView avatar={identity?.avatar ?? null} name={identity?.name ?? ''} size={60} />
          <View style={styles.headerText}>
            <ThemedText type="subtitle" numberOfLines={1} adjustsFontSizeToFit>
              {identity?.name ?? 'Профиль'}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {group?.name ?? profile.groupId}
              {profile.role === 'student' ? ` · ${courseLabel(profile.course)}` : ''}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {[group?.school?.name, ROLE_LABELS[profile.role]].filter(Boolean).join(' · ')}
            </ThemedText>
          </View>
        </ThemedView>

        <ListSection>
          <ListRow key="name" icon="person" color={TileColors.blue} title="Изменить имя" onPress={() => router.push({ pathname: '/name', params: { mode: 'edit' } })} />
          <ListRow key="avatar" icon="happy" color={TileColors.orange} title="Сменить аватар" onPress={() => router.push({ pathname: '/avatar', params: { mode: 'edit' } })} />
        </ListSection>

        <ListSection header="Учёба и работа" description="От группы зависит порядок расчётов и норм" footer="«Сменить роль» — заново: роль, школа, группа и курс.">
          <ListRow
            key="group"
            icon="people"
            color={TileColors.indigo}
            title="Группа"
            value={group?.name ?? profile.groupId}
            onPress={() => router.push({ pathname: '/school', params: { mode: 'group' } })}
          />
          <ListRow
            key="role"
            icon="swap-horizontal"
            color={TileColors.teal}
            title="Сменить роль"
            value={ROLE_LABELS[profile.role]}
            onPress={() => router.push({ pathname: '/welcome', params: { mode: 'edit' } })}
          />
        </ListSection>

        <FullNameCard />

        {profile.role === 'student' && (
          <ListSection
            header="Расписание"
            description="Номера недель на Главной"
            footer="От начала семестра считаются номера недель: его неделя (пн–вс) — неделя № 1. Для второго семестра поставьте его первый день. Чётность меняйте, если пары «только чётные / нечётные» показываются не в ту неделю.">
            <ListRow
              key="semester"
              icon="calendar"
              color={TileColors.red}
              title="Начало семестра"
              right={
                <DateTimeField
                  mode="date"
                  value={isoToDate(settings.semesterStart)}
                  displayValue={formatDate(settings.semesterStart)}
                  onChange={(d) => updateSettings({ semesterStart: dateToIso(d) })}
                  accessibilityLabel="Начало семестра"
                />
              }
            />
            <ListRow
              key="parity"
              icon="repeat"
              color={TileColors.orange}
              title="Поменять чётность недель"
              right={
                <Switch
                  value={settings.paritySwapped}
                  onValueChange={(paritySwapped) => {
                    haptic.light();
                    updateSettings({ paritySwapped });
                  }}
                  accessibilityLabel="Поменять чётность недель"
                />
              }
            />
          </ListSection>
        )}

        <ListSection header="Оформление" description="Светлая, тёмная или как на телефоне">
          <View key="theme" style={styles.cellPad}>
            <ChoiceChips options={THEME_OPTIONS} value={settings.theme} onChange={(theme) => updateSettings({ theme })} stretch />
          </View>
          {settings.startCardHidden && (
            <ListRow
              key="start"
              icon="flag"
              color={TileColors.green}
              title="Показать «С чего начать»"
              subtitle="Четыре шага на Главной"
              onPress={() => updateSettings({ startCardHidden: false })}
            />
          )}
          {/* Для показа: облачко «Здесь профиль и настройки» у аватарки появится снова. */}
          <ListRow
            key="tips"
            icon="bulb"
            color={TileColors.orange}
            title="Показать подсказки снова"
            subtitle={tipShown === false ? 'Подсказка появится на вкладке' : 'Облачко у аватарки на вкладке'}
            onPress={() => {
              resetTips();
              appAlert('Подсказки включены', 'Вернитесь на вкладку — у аватарки появится «Здесь профиль и настройки».');
            }}
          />
        </ListSection>

        {/* PIN хранится в Связке ключей iPhone (SecureStore) — в браузере её нет, поэтому в веб-версии скрыт. */}
        {Platform.OS !== 'web' && (
          <ListSection
            header="Безопасность"
            description="Код при запуске приложения"
            footer="Код из 4 цифр спрашивается при запуске приложения. Это защита от случайного доступа, например если телефон взял кто-то другой, а не банковская безопасность. Не используйте код от банковской карты.">
            <ListRow
              key="pin"
              icon="lock-closed"
              color={TileColors.green}
              title="Вход по коду"
              right={<Switch value={hasPin} onValueChange={togglePin} accessibilityLabel="Вход по коду" />}
            />
          </ListSection>
        )}

        <DeveloperSection />
    </LargeTitleScreen>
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
    <ListSection
      header="ФИО для отчётов"
      description="Для титула PDF-отчёта"
      footer="Необязательно. Выводится в PDF-отчёте вместе с группой и курсом; если поле пустое — в отчёт попадает имя. Хранится только на телефоне, на сервер и в ИИ не отправляется.">
      <TextInput
        key="fio"
        style={[styles.cellInput, { color: theme.text }]}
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
    </ListSection>
  );
}

/** Свёрнутый раздел внизу профиля: настройки сервера ИИ-чата (нужны только при запуске с ноутбука). */
function DeveloperSection() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.devSection}>
      <ListSection>
        <ListRow
          key="dev"
          icon="code-slash"
          color={TileColors.gray}
          title="Для разработчика"
          subtitle="Сервер ИИ-чата"
          chevron={false}
          right={<Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />}
          onPress={() => setOpen((v) => !v)}
        />
      </ListSection>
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
  content: { gap: Spacing.three },
  headerCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three, borderRadius: 12 },
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  cellPad: { padding: 12 },
  cellInput: { fontSize: 17, paddingHorizontal: 16, paddingVertical: 12, minHeight: 44 },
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
