/**
 * npm run dev — сервер ИИ-чата и приложение Expo одной командой.
 *
 *  [server] — логи сервера (папка server), каждая строка подписана.
 *  [app]    — Expo запускается в этом же окне напрямую, без перехвата вывода:
 *             так QR-код читается и работают клавиши Expo (r — перезагрузить, Ctrl+C — выход).
 *
 * Дополнительные флаги передаются Expo:  npm run dev -- --tunnel   (автоадрес ИИ при этом не работает)
 * npm run demo — то же для показа: приложение без режима разработки (--no-dev --minify) — быстрее и плавнее,
 *                без красных экранов ошибок и меню разработчика.
 * Ctrl+C останавливает и сервер, и Expo.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = join(root, 'server');
const mobileDir = join(root, 'mobile');

const color = (code, text) => (process.stdout.isTTY ? `\x1b[${code}m${text}\x1b[0m` : text);
const tag = { server: color('36', '[server]'), app: color('32', '[app]') };

// ---- проверки перед запуском ----
const problems = [];
if (!existsSync(join(mobileDir, 'node_modules'))) {
  problems.push('Не установлены библиотеки приложения. Выполните один раз: npm run setup');
}
if (!existsSync(join(serverDir, '.env'))) {
  problems.push('Нет файла server/.env. Скопируйте: copy server\\.env.example server\\.env — и впишите ключ Gemini.');
}
const expoArgs = process.argv.slice(2);
const badArg = expoArgs.find((a) => !/^[\w=:.-]+$/.test(a));
if (badArg) problems.push(`Непонятный флаг для Expo: ${badArg}`);
if (problems.length > 0) {
  for (const p of problems) console.error(`${tag.app} ${p}`);
  process.exit(1);
}

// ---- сервер ИИ-чата ----
const server = spawn(process.execPath, ['--env-file=.env', 'src/index.ts'], {
  cwd: serverDir,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverReady = false;
let resolveReady;
const ready = new Promise((r) => (resolveReady = r));

for (const stream of [server.stdout, server.stderr]) {
  createInterface({ input: stream }).on('line', (line) => {
    console.log(`${tag.server} ${line}`);
    if (!serverReady && /Остановить: Ctrl\+C|исправьте server\/\.env/.test(line)) {
      serverReady = true;
      resolveReady();
    }
  });
}
server.on('exit', (code) => {
  resolveReady();
  if (!shuttingDown) {
    console.log(`${tag.server} Сервер остановился (код ${code}). ИИ-чат работать не будет, остальное приложение — работает.`);
  }
});

// Ждём, пока сервер напечатает адреса (не дольше 5 с), чтобы его строки не попали в середину QR-кода.
await Promise.race([ready, new Promise((r) => setTimeout(r, 5000))]);

// ---- Expo ----
console.log(`${tag.app} Запускаю Expo${expoArgs.length ? ' ' + expoArgs.join(' ') : ''}… QR-код появится ниже.`);
if (expoArgs.includes('--no-dev')) {
  console.log(`${tag.app} Режим показа (без разработки): первое открытие в Expo Go — до минуты, дальше быстро. Правки кода не подхватываются — перезапустите.`);
}
if (expoArgs.includes('--tunnel')) {
  console.log(`${tag.app} Режим --tunnel: в Профиле приложения выберите «Вручную» для сервера ИИ (автоадрес не работает).`);
}
const app = spawn(['npx', 'expo', 'start', ...expoArgs].join(' '), {
  cwd: mobileDir,
  stdio: 'inherit',
  shell: true,
});

let shuttingDown = false;
function stopAll(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (server.exitCode === null) server.kill();
  process.exit(code);
}
app.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
