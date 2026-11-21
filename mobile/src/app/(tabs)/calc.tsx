import { PlaceholderScreen } from '@/components/placeholder-screen';
import { useProfile } from '@/profile/profile-context';

/** Расчётный модуль — только для конструкций (РПЗС). */
export default function CalcScreen() {
  const { profile } = useProfile();

  if (profile?.specialtyId !== 'rpzs') {
    return (
      <PlaceholderScreen
        icon="calculator-outline"
        title="Расчёт пока только для РПЗС"
        text="Сейчас в приложении есть расчёт несущих конструкций (балки). Расчётные модули для других специальностей могут появиться позже. Нормы вашей специальности — во вкладке «Нормы»."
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
