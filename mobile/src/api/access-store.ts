/**
 * Код доступа и номер устройства для запросов к серверу ИИ (заголовки X-Access-Code, X-Device-Id).
 * Значения приходят из настроек (SettingsProvider) и держатся здесь, чтобы любой fetch мог их взять
 * без React. Имя и ФИО сюда не попадают.
 */

let state = { accessCode: '', deviceId: '' };

export function setAccessState(next: { accessCode: string; deviceId: string }): void {
  state = { ...next };
}

/** Заголовки для сервера ИИ. Пустые значения не отправляем. */
export function accessHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  if (state.accessCode.trim()) h['X-Access-Code'] = state.accessCode.trim();
  if (state.deviceId) h['X-Device-Id'] = state.deviceId;
  return h;
}
