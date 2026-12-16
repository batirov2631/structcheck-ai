import { Redirect } from 'expo-router';

import { WEB_SERVER_URL } from '@/chat/use-server-address';
import { nextIdentityStep } from '@/profile/identity';
import { useIdentity } from '@/profile/identity-context';
import { useProfile } from '@/profile/profile-context';
import { homeRouteFor } from '@/profile/use-finish-onboarding';
import { useSettings } from '@/settings/settings-context';

/**
 * Стартовый адрес «/»:
 *  - профиль есть, но нет имени или аватара (старая версия) — один раз имя и аватар, затем приветствие;
 *  - профиль есть — главная вкладка роли;
 *  - веб-версия с сервером в интернете — один раз «Код доступа к ИИ» (ввести или пропустить);
 *  - старый профиль, школу которого не определить, — один раз выбрать школу;
 *  - профиля нет — «Как вас зовут?» → «Выберите аватар» → «Кто вы?» (с того шага, где остановились).
 */
export default function Index() {
  const { profile, pendingSchool } = useProfile();
  const { identity } = useIdentity();
  const { settings } = useSettings();
  const step = nextIdentityStep(identity);
  if (profile !== null) {
    if (step === 'name') return <Redirect href={{ pathname: '/name', params: { mode: 'migrate' } }} />;
    if (step === 'avatar') return <Redirect href={{ pathname: '/avatar', params: { mode: 'migrate' } }} />;
    if (WEB_SERVER_URL && !settings.accessAsked) {
      return <Redirect href={{ pathname: '/access-code', params: { mode: 'first' } }} />;
    }
    if (step === 'greeting') return <Redirect href="/greeting" />;
    return <Redirect href={homeRouteFor(profile.role)} />;
  }
  if (pendingSchool !== null) {
    return <Redirect href={{ pathname: '/school', params: { mode: 'reschool' } }} />;
  }
  if (step === 'name') return <Redirect href="/name" />;
  if (step === 'avatar') return <Redirect href="/avatar" />;
  return <Redirect href="/welcome" />;
}
