import { Redirect } from 'expo-router';

import { useProfile } from '@/profile/profile-context';
import { homeRouteFor } from '@/profile/use-finish-onboarding';

/** Стартовый адрес «/»: сразу открываем главную вкладку для своей роли. */
export default function Index() {
  const { profile } = useProfile();
  if (profile === null) return <Redirect href="/welcome" />;
  return <Redirect href={homeRouteFor(profile.role)} />;
}
