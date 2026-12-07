import { describe, expect, it } from 'vitest';
import { AiError, askAi, joinContext } from '../src/lib/ai';
import { pickPages, platformSummary } from '../src/lib/aiContext';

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

describe('askAi بثاً', () => {
  const stream = (parts: string[]) => (async () => new Response(new ReadableStream({ start(c) { parts.forEach((x) => c.enqueue(new TextEncoder().encode(x))); c.close(); } }), { headers: { 'content-type': 'text/event-stream' } })) as unknown as typeof fetch;
  it('يجمع القطع ويبلغ بالتقدم ثم ما تبقى', async () => {
    const seen: string[] = [];
    const r = await askAi('t', req, stream(['data: {"t":"مر"}\n\ndata: {"t":"ح', 'با"}\n\ndata: {"done":true,"left":7}\n\n']), (x) => seen.push(x));
    expect(r).toEqual({ answer: 'مرحبا', left: 7 });
    expect(seen).toEqual(['مر', 'مرحبا']);
  });
  it('حدث الخطأ الأخير أو البث الفارغ يعطي model', async () => {
    await expect(askAi('t', req, stream(['data: {"done":true,"error":"model"}\n\n']))).rejects.toMatchObject({ code: 'model' });
    await expect(askAi('t', req, stream([]))).rejects.toMatchObject({ code: 'model' });
  });
  it('يطلب البث', async () => {
    let sent: { stream?: boolean } = {};
    await askAi('t', req, (async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response('{"answer":"x"}'); }) as unknown as typeof fetch);
    expect(sent.stream).toBe(true);
  });
});

describe('joinContext', () => {
  it('يسقط الفارغ ويقص', () => {
    expect(joinContext(['أ', '', undefined, false, 'ب'])).toBe('أ\nب');
    expect(joinContext(['x'.repeat(100)], 10)).toHaveLength(10);
  });
});

describe('سياق المنصة', () => {
  it('ملخص بموادك ومهامك ومحاضراتك ويحترم الحد', () => {
    const text = platformSummary({
      subjects: ['فيزياء', 'رياضة'],
      open: [{ title: 'حل الشيت', subject: 'فيزياء', due: '2026-12-10', late: true }],
      lectures: [{ subject: 'فيزياء', titles: ['المحاضرة 1', 'المحاضرة 2'] }, { subject: 'رياضة', titles: [] }],
    });
    expect(text).toContain('فيزياء، رياضة');
    expect(text).toContain('- حل الشيت (فيزياء) الموعد 2026-12-10 [متأخرة]');
    expect(text).toContain('محاضرات فيزياء: المحاضرة 1 | المحاضرة 2');
    expect(text).not.toContain('محاضرات رياضة');
    expect(platformSummary({ subjects: [], open: [], lectures: [] })).toContain('لا مهام مفتوحة');
    expect(platformSummary({ subjects: ['ا'.repeat(5000)], open: [], lectures: [] }, 100)).toHaveLength(100);
  });
  it('يختار صفحات الملف الأقرب للسؤال بترتيبها', () => {
    const pages = ['مقدمة عامة', 'قانون نيوتن الثاني: القوة = الكتلة × التسارع', 'جدول المراجع', 'تطبيقات قانون نيوتن في الحركة'];
    const out = pickPages(pages, 'اشرح قانون نيوتن');
    expect(out).toBe('[صفحة 2]\nقانون نيوتن الثاني: القوة = الكتلة × التسارع\n[صفحة 4]\nتطبيقات قانون نيوتن في الحركة');
    // لا تطابق: الصفحات الأولى
    expect(pickPages(pages, 'zzz', 40).startsWith('[صفحة 1]')).toBe(true);
    expect(pickPages([], 'س')).toBe('');
  });
  it('الميزانية تحدد ما يدخل، والتشكيل لا يمنع التطابق', () => {
    const big = ['كلمة '.repeat(2000), 'الْمُعَادَلَةُ المعادلة هنا'];
    const out = pickPages(big, 'المعادلة', 100);
    expect(out).toContain('[صفحة 2]');
    expect(out).not.toContain('[صفحة 1]');
  });
});
