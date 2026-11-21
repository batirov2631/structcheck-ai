import { Redirect } from 'expo-router';

import { useProfile } from '@/profile/profile-context';
import { homeRouteFor } from '@/profile/use-finish-onboarding';

/**
 * Стартовый адрес «/»:
 *  - профиль есть — главная вкладка роли;
 *  - старый профиль с группой не из списка — один раз выбрать школу и группу;
 *  - профиля нет — «Кто вы?».
 */
export default function Index() {
  const { profile, pendingRegroup } = useProfile();
  if (profile !== null) return <Redirect href={homeRouteFor(profile.role)} />;
  if (pendingRegroup !== null) {
    return <Redirect href={{ pathname: '/school', params: { mode: 'regroup' } }} />;
  }
  return <Redirect href="/welcome" />;
}
