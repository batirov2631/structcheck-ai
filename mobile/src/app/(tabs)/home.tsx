import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ProfileBadge } from '@/components/profile-badge';

/** Главная специалиста. Набор функций автор определит позже. */
export default function HomeScreen() {
  return (
    <PlaceholderScreen
      header={<ProfileBadge />}
      icon="home-outline"
      title="Главная"
      text="Здесь будет быстрый доступ к расчётам и нормам. Пока пользуйтесь вкладками внизу."
    />
  );
}
