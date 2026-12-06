import { describe, expect, it } from 'vitest';
import { AiError, askAi, joinContext } from '../src/lib/ai';

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const req = { question: 'س', lang: 'ar' as const };

describe('askAi', () => {
  it('يعيد الجواب وما تبقى', async () => {
    expect(await askAi('t', req, reply(200, { answer: 'ج', left: 3 }))).toEqual({ answer: 'ج', left: 3 });
  });
  it('يحول حالات الخادم إلى رموز', async () => {
    for (const [status, code] of [[401, 'auth'], [403, 'member'], [429, 'limit'], [501, 'off'], [503, 'busy'], [502, 'model'], [500, 'model']] as const) {
      await expect(askAi('t', req, reply(status, { limit: 15 }))).rejects.toMatchObject({ code });
    }
    await expect(askAi('t', req, reply(429, { limit: 15 }))).rejects.toMatchObject({ limit: 15 });
  });
  it('فشل الشبكة والرد الفارغ', async () => {
    await expect(askAi('t', req, (async () => { throw new TypeError('x'); }) as unknown as typeof fetch)).rejects.toBeInstanceOf(AiError);
    await expect(askAi('t', req, reply(200, {}))).rejects.toMatchObject({ code: 'model' });
  });
  it('يرسل الرمز في الترويسة', async () => {
    let seen = '';
    await askAi('abc', req, (async (_u: string, init: RequestInit) => { seen = (init.headers as Record<string, string>).authorization; return new Response('{"answer":"x"}'); }) as unknown as typeof fetch);
    expect(seen).toBe('Bearer abc');
  });
});

describe('joinContext', () => {
  it('يسقط الفارغ ويقص', () => {
    expect(joinContext(['أ', '', undefined, false, 'ب'])).toBe('أ\nب');
    expect(joinContext(['x'.repeat(100)], 10)).toHaveLength(10);
  });
});
