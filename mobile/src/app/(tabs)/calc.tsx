import { PlaceholderScreen } from '@/components/placeholder-screen';
import { hasBeamCalc } from '@/profile/groups';
import { useProfile } from '@/profile/profile-context';

/** Расчётный модуль — только для группы РПЗС. */
export default function CalcScreen() {
  const { profile } = useProfile();

  if (!profile || !hasBeamCalc(profile.groupId)) {
    return (
      <PlaceholderScreen
        icon="calculator-outline"
        title="Расчёт пока только для РПЗС"
        text="Сейчас в приложении есть расчёт несущих конструкций (балки) для группы РПЗС. Расчётные модули для других групп могут появиться позже. Нормы — во вкладке «Нормы»."
      />
    );
  }

  return (
    <PlaceholderScreen
      icon="calculator-outline"
      title="Расчёт балки"
      text="Здесь появится экран ввода данных балки и результат. Расчётное ядро (реакции, момент, прогиб) уже готово и проверено тестами; проверки по СП РК EN добавим, когда будет пример от преподавателя."
    />
  );
}
