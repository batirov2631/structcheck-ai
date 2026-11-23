import { Redirect } from 'expo-router';

import { nextIdentityStep } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { useProfile } from '@/profile/profile-context';
import { homeRouteFor } from '@/profile/use-finish-onboarding';

/**
 * Стартовый адрес «/»:
 *  - профиль есть, но нет имени или аватара (старая версия) — один раз имя и аватар, затем приветствие;
 *  - профиль есть — главная вкладка роли;
 *  - старый профиль с группой не из списка — один раз выбрать школу и группу;
 *  - профиля нет — «Как вас зовут?» → «Выберите аватар» → «Кто вы?» (с того шага, где остановились).
 */
export default function Index() {
  const { profile, pendingRegroup } = useProfile();
  const { identity } = useIdentity();
  const step = nextIdentityStep(identity);
  if (profile !== null) {
    if (step === 'name') return <Redirect href={{ pathname: '/name', params: { mode: 'migrate' } }} />;
    if (step === 'avatar') return <Redirect href={{ pathname: '/avatar', params: { mode: 'migrate' } }} />;
    if (step === 'greeting') return <Redirect href="/greeting" />;
    return <Redirect href={homeRouteFor(profile.role)} />;
  }
  if (pendingRegroup !== null) {
    return <Redirect href={{ pathname: '/school', params: { mode: 'regroup' } }} />;
  }
  if (step === 'name') return <Redirect href="/name" />;
  if (step === 'avatar') return <Redirect href="/avatar" />;
  return <Redirect href="/welcome" />;
}
