/**
 * «Объяснить с ИИ» и контекст расчёта для ИИ-чата.
 * На сервер уходят только данные расчёта: исходные данные, проверки, ход расчёта, пометки.
 * Имя, ФИО и аватар не отправляются. fetch передаётся параметром, чтобы тесты не ходили в сеть.
 */

import { aiTimeoutMs, apiFetch } from '../api/fetch';
import { parseSources, UNREACHABLE_MESSAGE, type ChatSource } from '../chat/client';
import type { SteelBeamInput, SteelBeamResult } from '../core/beam/steelBeam';
import { REPORT_DISCLAIMER } from '../report/html';
import { BEAM_FIELDS, SECTION_FIELDS, type SteelForm } from './form';
import { checkRows } from './summary';

export interface ExplainPayload {
  role: 'student' | 'specialist';
  group: string;
  title: string;
  verdict: SteelBeamResult['verdict'];
  inputs: { label: string; value: string }[];
  checks: { title: string; status: 'ok' | 'fail' | 'none'; percent: number | null; detail: string }[];
  steps: { title: string; text: string; ref: string }[];
  notes: string[];
}

export function calcTitle(form: SteelForm): string {
  const name = form.designation.trim();
  return `Стальная балка${name ? ` ${name}` : ''}, ${form.grade}`;
}

function inputRows(form: SteelForm, input: SteelBeamInput): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  for (const f of [...SECTION_FIELDS, ...BEAM_FIELDS]) {
    if (f.key === 'n') {
      rows.push({ label: f.label, value: input.deflectionLimitN === null ? 'не задан' : `L/${form.values.n}` });
      continue;
    }
    const v = (form.values[f.key] ?? '').trim();
    if (v) rows.push({ label: f.label, value: `${v}${f.unit ? ` ${f.unit}` : ''}` });
  }
  return rows;
}

export function buildExplainPayload(
  form: SteelForm,
  input: SteelBeamInput,
  result: SteelBeamResult,
  who: { role: 'student' | 'specialist'; group: string },
): ExplainPayload {
  return {
    role: who.role,
    group: who.group,
    title: calcTitle(form),
    verdict: result.verdict,
    inputs: inputRows(form, input),
    checks: checkRows(result).map(({ title, status, percent, detail }) => ({ title, status, percent, detail })),
    steps: result.steps.slice(0, 12).map((s) => ({ title: s.title, text: s.text.slice(0, 800), ref: s.ref.slice(0, 400) })),
    notes: [...result.reasons, ...result.notes].filter((n) => n !== REPORT_DISCLAIMER).slice(0, 10),
  };
}

/** Сводка расчёта для ИИ-чата («📎 Расчёт»): текстом, не длиннее 3000 знаков. */
export const MAX_CALC_CONTEXT = 3000;

export function calcContextText(p: ExplainPayload): string {
  const verdict = p.verdict === 'ok' ? 'проходит' : p.verdict === 'fail' ? 'не проходит' : 'не может быть проверена этой версией';
  const text = [
    `${p.title} — ${verdict}.`,
    `Исходные данные: ${p.inputs.map((x) => `${x.label} ${x.value}`).join('; ')}.`,
    `Проверки: ${p.checks.map((c) => `${c.title} — ${c.status === 'ok' ? 'проходит' : c.status === 'fail' ? 'не проходит' : 'не проверено'}${c.percent === null ? '' : ` (${c.percent} %)`}: ${c.detail}`).join('; ')}.`,
    `Ход расчёта: ${p.steps.map((s) => `${s.title}: ${s.text} [${s.ref}]`).join(' | ')}`,
  ].join('\n');
  return text.length > MAX_CALC_CONTEXT ? `${text.slice(0, MAX_CALC_CONTEXT - 1)}…` : text;
}

/** Подпись плашки в чате: «Балка 30Б1 · S275 · не проходит». */
export function calcChipLabel(p: ExplainPayload): string {
  const v = p.verdict === 'ok' ? 'проходит' : p.verdict === 'fail' ? 'не проходит' : 'не проверено';
  return `${p.title.replace(/^Стальная балка/, 'Балка').replace(/, (S\d+)$/, ' · $1')} · ${v}`;
}

// ---------- запрос к серверу ----------

export interface Explanation {
  answer: string;
  /** «Пересказ ИИ, расчёт выполнен по формулам.» */
  disclaimer: string;
  sources: ChatSource[];
}

export type ExplainOutcome = { ok: true; explanation: Explanation } | { ok: false; message: string };

export async function requestExplain(
  serverUrl: string,
  payload: ExplainPayload,
  fetchFn: typeof fetch = apiFetch,
  // Две модели по очереди (35 с + 40 с).
  timeoutMs = aiTimeoutMs(serverUrl),
): Promise<ExplainOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetchFn(`${serverUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (e) {
    return { ok: false, message: (e as Error)?.name === 'AbortError' ? 'Объяснение идёт слишком долго. Попробуйте ещё раз.' : UNREACHABLE_MESSAGE };
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // не JSON — ниже общая ошибка
  }
  if (res.ok) {
    const d = data as { answer?: unknown; disclaimer?: unknown; sources?: unknown } | null;
    if (typeof d?.answer === 'string' && d.answer.trim() !== '') {
      return {
        ok: true,
        explanation: {
          answer: d.answer.trim(),
          disclaimer: typeof d.disclaimer === 'string' ? d.disclaimer : 'Пересказ ИИ, расчёт выполнен по формулам.',
          sources: parseSources(d.sources),
        },
      };
    }
    return { ok: false, message: 'Сервер прислал пустой ответ. Попробуйте ещё раз.' };
  }
  if (res.status === 404) {
    return { ok: false, message: 'Сервер не знает «Объяснить с ИИ». Перезапустите npm run dev.' };
  }
  const message = (data as { error?: { message?: unknown } } | null)?.error?.message;
  return { ok: false, message: typeof message === 'string' ? message : `Сервер ответил ошибкой ${res.status}.` };
}
