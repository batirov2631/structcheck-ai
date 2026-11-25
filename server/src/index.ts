/**
 * Запуск локального сервера ИИ-чата: npm start (из папки server).
 * Настройки — в server/.env (образец — .env.example).
 */

import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';

import { createHandler } from './app.ts';
import { defaultIndexDir, loadNormsIndex, type NormsIndex } from './norms-index.ts';
import { embedQuery } from './rag.ts';
import { createCache } from './cache.ts';
import { loadConfig } from './config.ts';
import { callGemini } from './gemini.ts';
import { createRateLimiter } from './rate-limit.ts';

const loaded = loadConfig(process.env);
if (!loaded.ok) {
  console.error('Сервер не запущен — исправьте server/.env:');
  for (const e of loaded.errors) console.error(`  • ${e}`);
  process.exit(1);
}
const { config } = loaded;

// Индекс норм для поиска в ИИ-чате (npm run index:norms в корне проекта).
let normsIndex: NormsIndex | null = null;
const indexDir = defaultIndexDir();
try {
  normsIndex = loadNormsIndex(indexDir);
} catch (e) {
  console.error(`Индекс норм не загружен: ${(e as Error).message}`);
}
const embedModel = (process.env.GEMINI_EMBED_MODEL ?? '').trim();
const index = normsIndex;

const handler = createHandler({
  config,
  limiter: createRateLimiter(config.perMinute, config.perDay),
  cache: createCache(),
  callGemini,
  normsIndex,
  embedQuery: index && embedModel && config.apiKey ? (q: string) => embedQuery(config.apiKey, embedModel, index.dims, q) : undefined,
});

/** IPv4-адреса ноутбука в локальной сети — их вписывают в приложение. */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => a!.address);
}

createServer(handler).listen(config.port, '0.0.0.0', () => {
  console.log('Сервер ИИ-чата запущен.');
  console.log(`Модель: ${config.model}`);
  console.log(
    config.fallbackModel
      ? `Запасная модель (если основная перегружена): ${config.fallbackModel}`
      : 'Запасная модель не задана (GEMINI_FALLBACK_MODEL в .env).',
  );
  console.log(`Лимит: ${config.perMinute} вопросов в минуту, ${config.perDay} в день`);
  console.log(
    index
      ? `Поиск по нормам: ${index.documents.length} документов, ${index.fragments.length} фрагментов (индекс от ${index.built}, папка ${indexDir})${embedModel ? '' : ' — НЕ задан GEMINI_EMBED_MODEL'}`
      : 'Поиск по нормам: индекса нет — ИИ-чат не будет отвечать (npm run index:norms в корне проекта).',
  );
  if (config.apiKey === '') {
    console.log('ВНИМАНИЕ: ключ Gemini не задан. Впишите GEMINI_API_KEY в server/.env и перезапустите (Ctrl+C, затем npm start).');
  }
  console.log(
    config.accessCode
      ? `Публичный режим: нужен код доступа (ACCESS_CODE), не больше ${config.aiPerHourDevice} запросов к ИИ в час с устройства.`
      : 'Код доступа не задан — ИИ доступен без кода (сервер на ноутбуке).',
  );
  // На Render (переменная RENDER задана) адреса локальной сети бессмысленны.
  if (process.env.RENDER) return;
  const ips = lanAddresses();
  if (ips.length === 0) {
    console.log('Сеть не найдена: подключите ноутбук к Wi-Fi.');
  } else {
    console.log('Адрес для приложения (Профиль → Сервер ИИ-чата):');
    for (const ip of ips) console.log(`  http://${ip}:${config.port}`);
  }
  console.log('Остановить: Ctrl+C');
});
