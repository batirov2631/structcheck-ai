import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ProfileBadge } from '@/components/profile-badge';

export default function TodayScreen() {
  return (
    <PlaceholderScreen
      header={<ProfileBadge />}
      icon="today-outline"
      title="Сегодня"
      text="Здесь будут пары на сегодня, список дел и дедлайны. Появится на этапе 4."
    />
  );
}
