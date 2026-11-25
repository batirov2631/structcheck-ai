/**
 * Публикация индекса норм для сервера на Render: npm run index:publish (в корне проекта).
 * Копирует ТОЛЬКО index.json и vectors.f32 из server/data/norms-index (рабочий индекс, не в git)
 * в server/norms-index (в git, приватный репозиторий). Кэш эмбеддингов и тексты PDF не копируются.
 *
 * Перед копированием проверяет (условия автора, 2026-11-25):
 *  - нет ключей (ключ Google API, GEMINI_API_KEY=) — иначе стоп;
 *  - телефоны и e-mail в текстах норм (выходные данные издателя: «Тел./факс … приёмная») в публикуемой
 *    копии заменяются на «[телефон удалён]» / «[e-mail удалён]»; векторы от этого не меняются;
 *  - каждый файл не больше 50 МБ.
 * Нарушено — ничего не копирует и выходит с ошибкой.
 */

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const FROM = join(ROOT, 'server', 'data', 'norms-index');
const TO = join(ROOT, 'server', 'norms-index');
const FILES = ['index.json', 'vectors.f32'];
const MAX_BYTES = 50 * 1024 * 1024;

/** Что ищем в тексте индекса. Номера документов вида «СП РК 5.01-102-2013» под «телефон» не попадают. */
export const FORBIDDEN = [
  // Префикс ключа собираем из частей, чтобы в репозитории не было его буквально.
  { name: 'ключ Google API', re: new RegExp(['AI', 'za'].join('') + '[0-9A-Za-z_-]{30,}') },
  { name: 'строка с ключом Gemini', re: /GEMINI_API_KEY\s*=/ },
  { name: 'e-mail', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/ },
  { name: 'телефон', re: /(?:\+7|8)[\s(-]*7\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/ },
];

export function findForbidden(text) {
  const found = [];
  for (const { name, re } of FORBIDDEN) {
    const m = re.exec(text);
    if (m) found.push(`${name}: «${m[0].slice(0, 12)}…» (позиция ${m.index})`);
  }
  return found;
}

const PHONE = FORBIDDEN.find((f) => f.name === 'телефон').re;
const EMAIL = FORBIDDEN.find((f) => f.name === 'e-mail').re;

/** Телефоны и e-mail в текстах фрагментов → пометка. Возвращает новый текст index.json и число замен. */
export function redactContacts(indexJsonText) {
  const meta = JSON.parse(indexJsonText);
  let replaced = 0;
  for (const f of meta.fragments) {
    const before = f.text;
    f.text = f.text
      .replace(new RegExp(PHONE.source, 'g'), () => (replaced++, '[телефон удалён]'))
      .replace(new RegExp(EMAIL.source, 'g'), () => (replaced++, '[e-mail удалён]'));
    if (before !== f.text) f.redacted = true;
  }
  return { text: JSON.stringify(meta), replaced, meta };
}

function mb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2).replace('.', ',')} МБ`;
}

function main() {
  for (const f of FILES) {
    if (!existsSync(join(FROM, f))) {
      console.error(`Нет ${f} в server/data/norms-index — сначала npm run index:norms.`);
      process.exit(1);
    }
  }
  let total = 0;
  for (const f of FILES) {
    const size = statSync(join(FROM, f)).size;
    total += size;
    console.log(`${f}: ${mb(size)}`);
    if (size > MAX_BYTES) {
      console.error(`СТОП: ${f} больше 50 МБ — не публикую (условие автора).`);
      process.exit(1);
    }
  }
  const { text, replaced, meta } = redactContacts(readFileSync(join(FROM, 'index.json'), 'utf8'));
  if (replaced > 0) console.log(`Телефоны и e-mail в текстах норм заменены пометкой: ${replaced}.`);
  // После замены — ничего запрещённого, иначе стоп (ключи не заменяем, а останавливаемся).
  const problems = findForbidden(text);
  if (problems.length > 0) {
    console.error('СТОП: в индексе найдено то, чего там быть не должно:');
    for (const p of problems) console.error(`  • ${p}`);
    process.exit(1);
  }
  mkdirSync(TO, { recursive: true });
  writeFileSync(join(TO, 'index.json'), text);
  copyFileSync(join(FROM, 'vectors.f32'), join(TO, 'vectors.f32'));
  console.log(
    `Опубликовано в server/norms-index: ${meta.documents.length} документов, ${meta.fragments.length} фрагментов, ` +
      `индекс от ${meta.built}, всего ${mb(total)}. Ключей и личных данных не найдено.`,
  );
  console.log('Дальше: git add server/norms-index → коммит → push (Render пересоберёт сервер сам).');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) main();
