/// <reference types="node" />
// Тест читает исходники с диска (Node.js), поэтому подключаем типы Node только здесь.
import { readdirSync, readFileSync, type Dirent } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sendChat } from '../chat/client';
import { extractFromPhoto } from '../photo/client';

/** Все .ts/.tsx в папке (без тестов). */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e: Dirent) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('ФИО и имя не уходят на сервер и в Gemini', () => {
  it('код связи с сервером (чат, фото, «Распознать текст») не обращается к ФИО, имени и аватару', () => {
    const files = [
      ...sources(join(__dirname, '..', 'chat')),
      ...sources(join(__dirname, '..', 'photo')),
      join(__dirname, '..', 'scan', 'ocr-client.ts'),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/fullName|identity|useIdentity|avatar/i);
    }
  });

  it('в запросах к серверу — только перечисленные поля', async () => {
    const bodies: Record<string, unknown>[] = [];
    const spy = (async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response('{"answer":"ok","fields":{}}', { status: 200 });
    }) as unknown as typeof fetch;

    await sendChat('http://x:1', { question: 'в', role: 'student', group: 'РПЗС', history: [] }, spy);
    await extractFromPhoto(
      'http://x:1',
      { imageBase64: 'AA', mimeType: 'image/jpeg', calcId: 'beam-udl', calcTitle: 'Балка', fields: [] },
      spy,
    );
    expect(Object.keys(bodies[0]).sort()).toEqual(['group', 'history', 'question', 'role']);
    expect(Object.keys(bodies[1]).sort()).toEqual(['calcId', 'calcTitle', 'fields', 'imageBase64', 'mimeType']);
  });
});
