import { describe, expect, it } from 'vitest';
import { AiError, askAi, joinContext } from '../src/lib/ai';
import { pickPages, platformSummary } from '../src/lib/aiContext';
import { cleanChats, matches, MAX_TEXT, sections, titleOf, trimChat, type AiChat } from '../src/lib/aiChats';
import { aiModels, modelOf, sees } from '../src/lib/aiModels';
import { chunks, fit, kindOf } from '../src/lib/attach';
import { parseBlocks, parseInline } from '../src/lib/markdown';
import { MODELS } from '../push-worker/src/ai';

const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const req = { question: 'س', lang: 'ar' as const };

describe('askAi', () => {
  it('يعيد الجواب وما تبقى', async () => {
    expect(await askAi('t', req, reply(200, { answer: 'ج', left: 3 }))).toMatchObject({ answer: 'ج', left: 3 });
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
    expect(r).toMatchObject({ answer: 'مرحبا', left: 7 });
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

describe('ماركداون الإجابات', () => {
  it('عناوين وقوائم وكود ومعادلة مستقلة', () => {
    const blocks = parseBlocks('## الحل\nنص أول\nسطر ثان\n\n- أ\n- ب\n\n1. واحد\n2) اثنان\n\n```py\nx = 1\n```\n$$\nx^2\n$$\n> اقتباس\n---');
    expect(blocks).toEqual([
      { type: 'h', level: 2, text: 'الحل' },
      { type: 'p', text: 'نص أول\nسطر ثان' },
      { type: 'ul', items: ['أ', 'ب'] },
      { type: 'ol', items: ['واحد', 'اثنان'] },
      { type: 'code', text: 'x = 1', lang: 'py' },
      { type: 'math', text: 'x^2' },
      { type: 'quote', text: 'اقتباس' },
      { type: 'hr' },
    ]);
  });
  it('الكود المفتوح بلا إغلاق لا يبتلع الصفحة ولا يسقط', () => {
    expect(parseBlocks('```\na\nb')).toEqual([{ type: 'code', text: 'a\nb', lang: '' }]);
    expect(parseBlocks('')).toEqual([]);
  });
  it('تأكيد داخل السطر مع حماية المعادلات', () => {
    expect(parseInline('هذا **مهم** و *مائل* و `x`')).toEqual([
      { type: 'text', value: 'هذا ' }, { type: 'b', value: 'مهم' }, { type: 'text', value: ' و ' }, { type: 'i', value: 'مائل' }, { type: 'text', value: ' و ' }, { type: 'code', value: 'x' },
    ]);
    expect(parseInline('القيمة $a*b*c$ هنا')).toEqual([{ type: 'text', value: 'القيمة ' }, { type: 'math', value: 'a*b*c' }, { type: 'text', value: ' هنا' }]);
    expect(parseInline('**قانون $F=ma$**')).toEqual([{ type: 'b', value: 'قانون $F=ma$' }]);
  });
  it('HTML يبقى نصاً', () => {
    expect(parseInline('<img src=x onerror=1>')).toEqual([{ type: 'text', value: '<img src=x onerror=1>' }]);
  });
});

describe('سجل المحادثات', () => {
  const chat = (id: string, at: number, content = 'س'): AiChat => ({ id, title: id, about: '', model: 'balanced', createdAt: at, updatedAt: at, messages: [{ role: 'user', content, at }] });
  it('القص: الأحدث فقط، والنص مقصوص، وتبدأ بسؤال', () => {
    const messages = Array.from({ length: 70 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: 'ا'.repeat(7000), at: i }));
    const out = trimChat({ ...chat('a', 1), messages });
    expect(out.messages.length).toBeLessThanOrEqual(60);
    expect(out.messages[0].role).toBe('user');
    expect(out.messages.every((m) => m.content.length === MAX_TEXT)).toBe(true);
  });
  it('تنظيف المخزَّن: التالف يسقط والمرتب بالأحدث', () => {
    const out = cleanChats([chat('old', 1), null, { id: 'x' }, { id: 'bad', messages: 5 }, chat('new', 9), { ...chat('mix', 5), messages: [{ role: 'system', content: 'ز' }, { role: 'user', content: 'س', at: 5 }] }]);
    expect(out.map((c) => c.id)).toEqual(['new', 'mix', 'old']);
    expect(out[1].messages).toHaveLength(1);
    expect(cleanChats('nope')).toEqual([]);
  });
  it('التجميع بالأيام والبحث بالنص', () => {
    const now = new Date(2026, 11, 7, 15).getTime(), day = 86_400_000;
    const list = [chat('t', now - 1000), chat('w', now - 3 * day), chat('o', now - 30 * day, 'تكامل')];
    expect(sections(list, now).map((g) => [g.section, g.chats.map((c) => c.id)])).toEqual([['today', ['t']], ['week', ['w']], ['older', ['o']]]);
    expect(list.filter((c) => matches(c, 'تكامل')).map((c) => c.id)).toEqual(['o']);
    expect(titleOf('  سطر\n\nطويل  ')).toBe('سطر طويل');
  });
  it('مفاتيح النماذج وتكلفتها تطابق الخادم', () => {
    expect(aiModels.map((m) => [m.key, m.cost])).toEqual(Object.entries(MODELS).map(([k, v]) => [k, v.weight]));
    expect(modelOf('???').key).toBe('balanced');
  });
});

describe('مرفقات المساعد', () => {
  it('نوع الملف بالنوع أو الامتداد', () => {
    expect(kindOf({ name: 'a.jpg', type: 'image/jpeg' })).toBe('image');
    expect(kindOf({ name: 'lec.PDF', type: '' })).toBe('pdf');
    expect(kindOf({ name: 'main.py', type: '' })).toBe('text');
    expect(kindOf({ name: 'notes.txt', type: 'text/plain' })).toBe('text');
    expect(kindOf({ name: 'x.docx', type: 'application/vnd.openxmlformats' })).toBe('other');
  });
  it('تقسيم النص إلى مقاطع على حدود الفقرات، وإلا بالحجم', () => {
    const text = Array.from({ length: 10 }, (_, i) => `فقرة ${i} ${'ك'.repeat(400)}`).join('\n\n');
    const parts = chunks(text, 1500);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((x) => x.length <= 2300)).toBe(true);
    expect(chunks('س'.repeat(5000), 1500).every((x) => x.length <= 2300)).toBe(true);
    expect(chunks('   ')).toEqual([]);
  });
  it('تصغير الأبعاد يحفظ النسبة ولا يكبّر', () => {
    expect(fit(4000, 2000, 1280)).toEqual({ w: 1280, h: 640 });
    expect(fit(600, 400, 1280)).toEqual({ w: 600, h: 400 });
  });
  it('الموديلات التي ترى الصور تطابق الخادم', () => {
    for (const m of aiModels) expect(sees(m.key)).toBe(Boolean(MODELS[m.key].vision));
  });
  it('أسماء المرفقات تبقى في السجل بلا صورها', () => {
    const [chat] = cleanChats([{ id: 'c', messages: [{ role: 'user', content: 'س', at: 1, files: [{ name: 'a.png', kind: 'image' }, { name: 'x', kind: 'exe' }, 7] }] }]);
    expect(chat.messages[0].files).toEqual([{ name: 'a.png', kind: 'image' }]);
  });
});
