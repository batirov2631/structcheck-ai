/**
 * Сборка веб-версии для EAS Hosting с адресом сервера ИИ на Render:
 *   npm run web:export -- https://structcheck-ai-server.onrender.com
 * Адрес попадает в сборку через EXPO_PUBLIC_API_URL (Expo подставляет его при npx expo export).
 * В Expo Go он не используется — там автоадрес ноутбука.
 * После сборки проверяем: адрес в коде, манифест и иконка «На экран Домой» на месте.
 * Дальше: cd mobile → eas deploy (первый раз) или eas deploy --prod.
 */

import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
/** Ключ Google API: префикс собираем из частей, чтобы в репозитории не было его буквально. */
const GOOGLE_KEY = new RegExp(['AI', 'za'].join('') + '[0-9A-Za-z_-]{30,}');
const MOBILE = join(ROOT, 'mobile');
const DIST = join(MOBILE, 'dist');

const url = (process.argv[2] ?? process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9.-]+$/i.test(url)) {
  console.error('Укажите адрес сервера на Render (https, без пути), например:');
  console.error('  npm run web:export -- https://structcheck-ai-server.onrender.com');
  process.exit(1);
}

console.log(`Собираю веб-версию с сервером ИИ: ${url}`);
execSync('npx expo export --platform web --clear', {
  cwd: MOBILE,
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_API_URL: url },
});

const problems = [];
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
if (!html.includes('rel="manifest"')) problems.push('нет ссылки на manifest.json в index.html');
for (const f of ['manifest.json', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) {
  if (!existsSync(join(DIST, f))) problems.push(`нет ${f}`);
}
const jsDir = join(DIST, '_expo', 'static', 'js', 'web');
const js = readdirSync(jsDir).map((f) => readFileSync(join(jsDir, f), 'utf8')).join('\n');
if (!js.includes(url.replace(/^https:\/\//, ''))) problems.push('адрес сервера не попал в сборку');
// Ищем значение ключа (ключ Google API или «GEMINI_API_KEY=значение»), а не само название в подсказках приложения.
if (/GEMINI_API_KEY\s*=\s*[A-Za-z0-9]/.test(js) || GOOGLE_KEY.test(js)) problems.push('в сборке похоже на ключ Gemini — СТОП');

if (problems.length) {
  console.error('Сборка с ошибками:');
  for (const p of problems) console.error(`  • ${p}`);
  process.exit(1);
}
console.log('\nГотово: mobile/dist. Адрес сервера, манифест и иконки на месте, ключей нет.');
console.log('Дальше: cd mobile, затем eas deploy (первый раз выберет имя сайта) или eas deploy --prod.');
