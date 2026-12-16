/**
 * Вкладка «Главная» (цвет вкладки — синий).
 * Сверху — крупная цветная карточка «Спросить ИИ по нормам», ниже — «С чего начать»
 * для новых пользователей (скрывается кнопкой «Скрыть»).
 *  Студент: переключатель «Сегодня | Неделя» — пары, дела и дедлайны на сегодня или расписание по неделям.
 *  Специалист: быстрый доступ к ИИ, нормам и «Фото в PDF» (балка — в «Расчётах»).
 * Профиль — аватарка в углу крупного заголовка.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { HeroCard } from '@/components/hero-card';
import { ListRow, ListSection } from '@/components/ios-list';
import { LargeTitleScreen } from '@/components/large-title-screen';
import { SegmentedControl } from '@/components/segmented-control';
import { StartCard } from '@/components/start-card';
import { HeroColors, TileColors } from '@/constants/theme';
import { TodayView } from '@/home/today-view';
import { WeekView } from '@/home/week-view';
import { useNow } from '@/hooks/use-now';
import { schoolAndCourse } from '@/profile/profile';
import { useProfile } from '@/profile/profile-context';
import { dateToIso, WEEKDAY_FULL, weekdayIndex } from '@/schedule/dates';
import { formatDayMonthLong } from '@/today/today';

type View = 'today' | 'week';
const VIEWS = [
  { value: 'today', label: 'Сегодня' },
  { value: 'week', label: 'Неделя' },
] as const;

export default function HomeScreen() {
  const { profile } = useProfile();
  const now = useNow();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<View>(params.view === 'week' ? 'week' : 'today');

  // Переход на /home?view=week (например, после сохранения пары) открывает «Неделю».
  useEffect(() => {
    if (params.view === 'week' || params.view === 'today') setView(params.view);
  }, [params.view]);

  if (profile === null) return null;
  const today = dateToIso(now);
  const subtitle = `${WEEKDAY_FULL[weekdayIndex(today)]}, ${formatDayMonthLong(today)} · ${schoolAndCourse(profile)}`;

  const heroes = (
    <>
      <HeroCard
        icon="sparkles"
        color={HeroColors.purple}
        title="Спросить ИИ по нормам"
        subtitle="Ответ со ссылкой на документ и пункт"
        onPress={() => router.navigate('/chat')}
      />
      <StartCard />
    </>
  );

  if (profile.role !== 'student') {
    return (
      <LargeTitleScreen tab="home" title="Главная" subtitle={subtitle}>
        {heroes}
        <ListSection header="Быстрый доступ" description="Нормы и документы для объекта">
          <ListRow key="norms" icon="book" color={TileColors.green} title="Нормы" subtitle="СП РК, ГОСТ, поиск и избранное" onPress={() => router.navigate('/norms')} />
          <ListRow key="scan" icon="document-text" color={TileColors.red} title="Фото в PDF" subtitle="Снять документ и собрать PDF" onPress={() => router.push('/scan')} />
        </ListSection>
      </LargeTitleScreen>
    );
  }

  return (
    <LargeTitleScreen tab="home" title="Главная" subtitle={subtitle} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {heroes}
      <SegmentedControl options={VIEWS} value={view} onChange={setView} accessibilityLabel="Сегодня или неделя" />
      {view === 'today' ? <TodayView onOpenWeek={() => setView('week')} /> : <WeekView />}
    </LargeTitleScreen>
  );
}
