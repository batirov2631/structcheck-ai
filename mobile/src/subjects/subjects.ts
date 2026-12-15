/**
 * Предметы (2026-12-16): общий список для пар, дедлайнов и дел. Отдельно не хранится — собирается из названий,
 * которые уже есть в парах, дедлайнах и делах. Одинаковые и почти одинаковые названия склеиваются в один пункт.
 * Чистые функции без React — их проверяют тесты (subjects.test.ts).
 */

/** Сравнение без учёта регистра, лишних пробелов и ё/е. */
export function normalizeSubject(name: string): string {
  return name.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

/** Короткие слова, пропуск которых не делает предмет другим: «Инженерная (и) компьютерная графика». */
const FILLER_WORDS = new Set(['и', 'в', 'во', 'с', 'по']);

/** Номер части: «Механика 1» и «Механика 2», «Архитектура I» и «Архитектура II» — разные предметы. */
function numberTokens(norm: string): string {
  return norm
    .split(' ')
    .filter((w) => /^\d+$/.test(w) || /^[ivxl]+$/.test(w))
    .join(' ');
}

function withoutFillers(norm: string): string {
  return norm
    .split(' ')
    .filter((w) => !FILLER_WORDS.has(w))
    .join(' ');
}

/** Расстояние Левенштейна (сколько букв вставить, удалить или заменить). */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Одинаковые: совпадают без учёта регистра, пробелов и ё/е. */
export function sameSubject(a: string, b: string): boolean {
  return normalizeSubject(a) === normalizeSubject(b);
}

/**
 * Почти одинаковые: отличаются 1–2 буквами или пропущенным коротким словом («и», «в»).
 * Чтобы не склеить разные предметы: короткие названия (до 6 букв) — только точное совпадение, до 10 букв — 1 буква;
 * разные номера частей («Механика 1» / «Механика 2») — всегда разные предметы.
 */
export function nearlySameSubject(a: string, b: string): boolean {
  const na = normalizeSubject(a);
  const nb = normalizeSubject(b);
  if (na === '' || nb === '') return false;
  if (na === nb) return true;
  if (numberTokens(na) !== numberTokens(nb)) return false;
  const fa = withoutFillers(na);
  const fb = withoutFillers(nb);
  if (fa === fb) return true;
  const len = Math.min(fa.length, fb.length);
  const allowed = len >= 10 ? 2 : len >= 6 ? 1 : 0;
  return allowed > 0 && editDistance(fa, fb) <= allowed;
}

/** Пункт списка выбора: одно название и все его написания в данных. */
export interface SubjectEntry {
  /** Показываемое название — самое частое написание (при равенстве — первое по алфавиту). */
  name: string;
  /** Все написания, которые склеены в этот пункт (точно как в данных). */
  variants: string[];
  /** Сколько раз встречается (пары + дедлайны + дела). */
  count: number;
}

const byRu = (a: string, b: string) => a.localeCompare(b, 'ru');

/** Названия из данных → список предметов по алфавиту, одинаковые и почти одинаковые — одним пунктом. */
export function buildSubjectList(names: readonly string[]): SubjectEntry[] {
  const counts = new Map<string, number>();
  for (const raw of names) {
    const n = raw.replace(/\s+/g, ' ').trim();
    if (n !== '') counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  // Частые написания первыми: они становятся основой пункта.
  const spellings = [...counts.entries()].sort((a, b) => b[1] - a[1] || byRu(a[0], b[0]));
  const groups: { variants: [string, number][] }[] = [];
  for (const [name, count] of spellings) {
    const group = groups.find((g) => g.variants.some(([v]) => nearlySameSubject(v, name)));
    if (group) group.variants.push([name, count]);
    else groups.push({ variants: [[name, count]] });
  }
  return groups
    .map((g) => ({
      name: g.variants[0][0],
      variants: g.variants.map(([v]) => v).sort(byRu),
      count: g.variants.reduce((s, [, c]) => s + c, 0),
    }))
    .sort((a, b) => byRu(a.name, b.name));
}

/** Пункт списка, к которому относится название (точное написание или почти такое же); нет — null. */
export function findSubject(list: readonly SubjectEntry[], name: string): SubjectEntry | null {
  if (name.trim() === '') return null;
  return (
    list.find((e) => e.variants.some((v) => sameSubject(v, name))) ??
    list.find((e) => e.variants.some((v) => nearlySameSubject(v, name))) ??
    null
  );
}

/** Импорт и ввод вручную: почти совпадает с существующим предметом — берём существующее название. */
export function matchExistingSubject(name: string, list: readonly SubjectEntry[]): string {
  const trimmed = name.replace(/\s+/g, ' ').trim();
  return findSubject(list, trimmed)?.name ?? trimmed;
}

/** Поиск в окне выбора: по части названия без учёта регистра и ё/е. */
export function filterSubjects(list: readonly SubjectEntry[], query: string): SubjectEntry[] {
  const q = normalizeSubject(query);
  if (q === '') return [...list];
  return list.filter((e) => e.variants.some((v) => normalizeSubject(v).includes(q)));
}

// ---- переименование, объединение и удаление во всех данных ----

interface WithSubject {
  subject?: string;
}

/** Данные, где встречаются предметы. */
export interface SubjectData<L extends WithSubject, D extends WithSubject, T extends WithSubject> {
  lessons: L[];
  deadlines: D[];
  todos: T[];
}

function hasVariant(variants: readonly string[], subject: string | undefined): boolean {
  return subject !== undefined && subject !== '' && variants.some((v) => v === subject);
}

/** Сколько пар, дедлайнов и дел с этим предметом (с любым его написанием). */
export function subjectUsage<L extends WithSubject, D extends WithSubject, T extends WithSubject>(
  data: SubjectData<L, D, T>,
  variants: readonly string[],
): { lessons: number; deadlines: number; todos: number } {
  const count = (items: readonly WithSubject[]) => items.filter((x) => hasVariant(variants, x.subject)).length;
  return { lessons: count(data.lessons), deadlines: count(data.deadlines), todos: count(data.todos) };
}

/**
 * Переименовать / объединить: все написания `variants` (одного или нескольких предметов) → `to`
 * во всех парах, дедлайнах и делах. Остальное не меняется.
 */
export function renameSubject<L extends WithSubject, D extends WithSubject, T extends WithSubject>(
  data: SubjectData<L, D, T>,
  variants: readonly string[],
  to: string,
): SubjectData<L, D, T> {
  const name = to.replace(/\s+/g, ' ').trim();
  const map = <X extends WithSubject>(items: X[]): X[] =>
    items.map((x) => (hasVariant(variants, x.subject) ? { ...x, subject: name } : x));
  return { lessons: map(data.lessons), deadlines: map(data.deadlines), todos: map(data.todos) };
}

export type RemoveSubjectResult<L extends WithSubject, D extends WithSubject, T extends WithSubject> =
  | { ok: true; data: SubjectData<L, D, T>; cleared: { deadlines: number; todos: number } }
  /** Есть пары с этим предметом: удалять нельзя (у пары предмет обязателен) — сначала переименуйте или объедините. */
  | { ok: false; lessons: number };

/**
 * Удалить предмет. Безопасный вариант (решение 2026-12-16): пока есть пары с этим предметом — не удаляем.
 * Иначе у дедлайнов и дел с этим предметом предмет убирается («Без предмета»); сами они не удаляются.
 */
export function removeSubject<L extends WithSubject, D extends WithSubject, T extends WithSubject>(
  data: SubjectData<L, D, T>,
  variants: readonly string[],
): RemoveSubjectResult<L, D, T> {
  const usage = subjectUsage(data, variants);
  if (usage.lessons > 0) return { ok: false, lessons: usage.lessons };
  const clear = <X extends WithSubject>(items: X[]): X[] =>
    items.map((x) => (hasVariant(variants, x.subject) ? { ...x, subject: '' } : x));
  return {
    ok: true,
    data: { lessons: data.lessons, deadlines: clear(data.deadlines), todos: clear(data.todos) },
    cleared: { deadlines: usage.deadlines, todos: usage.todos },
  };
}

/** «2 пары», «1 дедлайн», «5 дел» — для подтверждений. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many;
  return `${n} ${word}`;
}
