/// <reference types="node" />
// خادم الإشعارات: يعمل هنا بقاعدة SQLite حقيقية، وFirestore وخدمة الدفع محاكيان.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { b64u, unb64u } from '../push-worker/src/crypto';
import { preview } from '../push-worker/src/events';
import { BATCH, handle, quiet, remind, type Database, type Env } from '../push-worker/src/index';

const ORIGIN = 'https://app.test';
const PROJECT = 'demo-project';
const NOW = Date.parse('2026-12-01T10:00:00Z');

function database(): Database {
  const sql = new DatabaseSync(':memory:');
  const statement = (text: string, values: unknown[] = []) => {
    const args = () => values as (string | number | null)[];
    return {
      bind: (...next: unknown[]) => statement(text, next),
      first: async <T,>() => (sql.prepare(text).get(...args()) ?? null) as T | null,
      all: async <T,>() => ({ results: sql.prepare(text).all(...args()) as T[] }),
      run: async () => ({ meta: { changes: Number(sql.prepare(text).run(...args()).changes) } }),
    };
  };
  return { prepare: (text) => statement(text), batch: async (list) => { for (const s of list) await s.run(); } };
}

const rsa = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
const signer = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', signer.publicKey)), kid: 'k1' };
const part = (v: unknown) => b64u(new TextEncoder().encode(JSON.stringify(v)));
async function token(uid: string, claims: Record<string, unknown> = {}, key = signer.privateKey) {
  const body = `${part({ alg: 'RS256', kid: 'k1' })}.${part({ aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: uid, iat: NOW / 1000 - 10, exp: NOW / 1000 + 3600, ...claims })}`;
  return `${body}.${b64u(await crypto.subtle.sign(rsa, key, new TextEncoder().encode(body)))}`;
}

/** جهاز مشترك: يفك التشفير كما يفعل المتصفح (RFC 8291). */
async function device(host = 'fcm.googleapis.com', name = 'a') {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const hkdf = async (ikm: ArrayBuffer | Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as Uint8Array<ArrayBuffer>, info: info as Uint8Array<ArrayBuffer> },
      await crypto.subtle.importKey('raw', ikm as Uint8Array<ArrayBuffer>, 'HKDF', false, ['deriveBits']), length * 8));
  const text = (s: string) => new TextEncoder().encode(s);
  return {
    subscription: { endpoint: `https://${host}/send/${name}`, keys: { p256dh: b64u(publicKey), auth: b64u(auth) } },
    async open(body: Uint8Array) {
      const salt = body.slice(0, 16), length = body[20], sender = body.slice(21, 21 + length);
      const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256);
      const ikm = await hkdf(shared, auth, new Uint8Array([...text('WebPush: info\0'), ...publicKey, ...sender]), 32);
      const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await hkdf(ikm, salt, text('Content-Encoding: nonce\0'), 12) }, key, body.slice(21 + length)));
      expect(plain.at(-1)).toBe(2);
      return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
    },
  };
}

const value = (v: unknown): object => (typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? { timestampValue: new Date(v).toISOString() } : { arrayValue: { values: (v as unknown[]).map(value) } });

let docs: Record<string, Record<string, unknown>>;
let outsiders: Set<string>;
let managers: Set<string>;
let pushes: { url: string; headers: Record<string, string>; body: Uint8Array }[];
let gone: Set<string>;
let env: Env;

beforeEach(() => {
  docs = {}; outsiders = new Set(); managers = new Set(['boss']); pushes = []; gone = new Set();
  env = { DB: database(), FIREBASE_PROJECT: PROJECT, APP_ORIGIN: ORIGIN };
  vi.stubGlobal('fetch', async (input: string, init: { headers?: Record<string, string>; body?: Uint8Array } = {}) => {
    const url = new URL(input);
    if (url.hostname === 'www.googleapis.com') return Response.json({ keys: [jwk] });
    if (url.hostname === 'firestore.googleapis.com') {
      const uid = JSON.parse(new TextDecoder().decode(unb64u(init.headers!.authorization.split('.')[1]))).sub as string;
      const path = decodeURIComponent(url.pathname.split('/documents/v2/main/')[1]);
      if (outsiders.has(uid)) return new Response('{}', { status: 403 });
      if (path === 'members') return new Response('{}', { status: managers.has(uid) ? 200 : 403 });
      if (path === 'subjects') return Response.json({});
      // قاعدة المحادثات: أعضاؤها وحدهم يقرؤونها.
      const chat = /^chats\/([^/]+)/.exec(path)?.[1];
      if (chat && !(docs[`chats/${chat}`]?.members as string[] | undefined)?.includes(uid)) return new Response('{}', { status: 403 });
      const found = docs[path];
      if (!found) return new Response('{}', { status: 404 });
      return Response.json({ updateTime: new Date(NOW).toISOString(), fields: Object.fromEntries(Object.entries(found).map(([k, v]) => [k, value(v)])) });
    }
    pushes.push({ url: input, headers: init.headers!, body: init.body! });
    return new Response(null, { status: gone.has(input) ? 410 : 201 });
  });
});
afterEach(() => vi.unstubAllGlobals());

async function call(route: string, uid: string | null, body: unknown, extra: Record<string, string> = {}) {
  const headers: Record<string, string> = { origin: ORIGIN, ...(uid ? { authorization: `Bearer ${await token(uid)}` } : {}), ...extra };
  const response = await handle(new Request(`https://push.test${route}`, { method: 'POST', headers, body: JSON.stringify(body) }), env, NOW);
  return { status: response.status, body: (await response.json()) as { more?: boolean; sent?: number; ok?: boolean; error?: string } };
}
const register = async (uid: string, d: Awaited<ReturnType<typeof device>>, prefs: Record<string, unknown> = {}) =>
  expect((await call('/register', uid, { subscription: d.subscription, off: [], muted: [], lang: 'ar', ...prefs })).status).toBe(200);
const message = (uid: string, name: string, text: string, at = NOW) => ({ uid, name, text, imageUrl: '', createdAt: at });

describe('مساعد الدراسة', () => {
  const ask = (uid: string | null, body: Record<string, unknown> = { question: 'ما هو التفاضل؟' }) => call('/ask', uid, body) as Promise<{ status: number; body: { answer?: string; left?: number; error?: string; limit?: number } }>;
  let calls: { model: string; input: { messages: { role: string; content: string }[] } }[];
  beforeEach(() => {
    calls = [];
    env.AI = { run: async (model, input) => { calls.push({ model, input: input as never }); return { response: 'الجواب' }; } };
  });

  it('يجيب العضو ويعد ما تبقى له', async () => {
    const r = await ask('sara', { question: 'اشرح', context: 'محاضرة 1', lang: 'ar' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ answer: 'الجواب', left: 37, model: 'balanced' });
    expect(calls[0].input.messages[0].content).toContain('محاضرة 1');
    expect(calls[0].input.messages.at(-1)).toEqual({ role: 'user', content: 'اشرح' });
  });
  it('يقبل شكل choices أيضاً', async () => {
    env.AI = { run: async () => ({ choices: [{ message: { content: ' نص ' } }] }) };
    expect((await ask('sara')).body.answer).toBe('نص');
  });
  it('يرفض من لا رمز له وغير العضو والسؤال الفارغ', async () => {
    expect((await ask(null)).status).toBe(401);
    outsiders.add('mallory');
    expect((await ask('mallory')).status).toBe(403);
    expect((await ask('sara', { question: '   ' })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
  it('حد الطالب اليومي، ولا يتأثر به غيره', async () => {
    env.AI_PER_USER = '6';
    expect((await ask('sara')).status).toBe(200);
    expect((await ask('sara')).status).toBe(200);
    const over = await ask('sara');
    expect(over.status).toBe(429);
    expect(over.body.limit).toBe(6);
    expect((await ask('omar')).status).toBe(200);
    expect(calls).toHaveLength(3);
  });
  it('الحد الإجمالي يحمي الرصيد المجاني', async () => {
    env.AI_TOTAL = '6';
    await ask('sara'); await ask('omar');
    expect((await ask('ali')).status).toBe(503);
    // من رُفض بسبب الإجمالي لا تُحسب عليه نقاط
    env.AI_TOTAL = '9';
    expect((await ask('ali')).body.left).toBe(37);
  });
  it('فشل النموذج يعيد السؤال لصاحبه', async () => {
    env.AI = { run: async () => { throw new Error('boom'); } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await ask('sara')).status).toBe(502);
    env.AI = { run: async () => ({ response: 'ok' }) };
    expect((await ask('sara')).body.left).toBe(37);
  });
  it('يرسل خيار إيقاف التفكير، ويعيد المحاولة بدونه إن رفضه النموذج', async () => {
    const seen: unknown[] = [];
    env.AI = { run: async (_m, input) => { seen.push(input); if ('chat_template_kwargs' in (input as object)) throw new Error('unknown'); return { response: 'ok' }; } };
    expect((await ask('sara')).body.answer).toBe('ok');
    expect(seen).toHaveLength(2);
    expect(seen[1]).not.toHaveProperty('chat_template_kwargs');
  });
  it('البث: قطع نصية ثم حدث أخير بما تبقى', async () => {
    const enc = new TextEncoder();
    const sse = (rows: string[]) => new ReadableStream<Uint8Array>({ start(c) { rows.forEach((r) => c.enqueue(enc.encode(r))); c.close(); } });
    // قطعة تنقسم بين قراءتين، وشكلا response وchoices، و[DONE]
    env.AI = { run: async (_m, input) => { calls.push({ model: _m, input: input as never }); return sse(['data: {"response":"مر"}\n\ndata: {"choices":[{"delta":{"con', 'tent":"حبا"}}]}\n\ndata: [DONE]\n\n']); } };
    const headers = { origin: ORIGIN, authorization: `Bearer ${await token('sara')}` };
    const response = await handle(new Request('https://push.test/ask', { method: 'POST', headers, body: JSON.stringify({ question: 'س', stream: true }) }), env, NOW);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    const events = (await response.text()).split('\n\n').filter(Boolean).map((r) => JSON.parse(r.slice(6)));
    expect(events).toEqual([{ t: 'مر' }, { t: 'حبا' }, { done: true, left: 37, model: 'balanced' }]);
    expect((calls[0].input as unknown as { stream: boolean }).stream).toBe(true);
  });
  it('بث بلا نص يعيد السؤال لصاحبه ويرسل خطأ', async () => {
    env.AI = { run: async () => new ReadableStream<Uint8Array>({ start(c) { c.close(); } }) };
    const headers = { origin: ORIGIN, authorization: `Bearer ${await token('sara')}` };
    const response = await handle(new Request('https://push.test/ask', { method: 'POST', headers, body: JSON.stringify({ question: 'س', stream: true }) }), env, NOW);
    expect(JSON.parse((await response.text()).trim().slice(6))).toEqual({ done: true, error: 'model' });
    env.AI = { run: async () => ({ response: 'ok' }) };
    expect((await ask('sara')).body.left).toBe(37);
  });
  it('إن فشل النموذج الأساسي يجرّب الاحتياطي، بثاً وبدونه', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const used: string[] = [];
    env.AI = { run: async (m) => { used.push(m); return m.includes('llama-4') ? { response: '' } : { response: 'من الاحتياطي' }; } };
    const plain = await ask('sara');
    expect(plain.body.answer).toBe('من الاحتياطي');
    expect(plain.body.left).toBe(37);
    const headers = { origin: ORIGIN, authorization: `Bearer ${await token('sara')}` };
    env.AI = { run: async (m) => (m.includes('llama-4') ? new ReadableStream<Uint8Array>({ start(c) { c.close(); } }) : { response: 'بث احتياطي' }) };
    const r = await handle(new Request('https://push.test/ask', { method: 'POST', headers, body: JSON.stringify({ question: 'س', stream: true }) }), env, NOW);
    expect((await r.text()).split('\n\n').filter(Boolean).map((x) => JSON.parse(x.slice(6)))).toEqual([{ t: 'بث احتياطي' }, { done: true, left: 34, model: 'fast' }]);
    expect(used).toEqual(['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-4-26b-a4b-it']);
  });
  it('الصورة تُرسل مع السؤال الأخير وحده، وموديل لا يرى الصور يُستبدل بمن يراها', async () => {
    const image = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    const r = await ask('sara', { question: 'ما هذا؟', model: 'strong', images: [image, 'data:text/html;base64,AAAA', 'javascript:alert(1)', 5] });
    // strong لا يرى الصور: يصير balanced (3 نقاط)، والمقبول صورة واحدة فقط
    expect(calls[0].model).toBe('@cf/meta/llama-4-scout-17b-16e-instruct');
    expect(r.body).toMatchObject({ left: 37, model: 'balanced' });
    const sent = (calls[0].input as unknown as { messages: { role: string; content: unknown }[] }).messages.at(-1)!;
    expect(sent.content).toEqual([{ type: 'text', text: 'ما هذا؟' }, { type: 'image_url', image_url: { url: image } }]);
  });
  it('لا موديل يرى الصور وتسمح به الإدارة: يرفض دون خصم', async () => {
    docs['settings/ai'] = { models: ['qwen', 'strong'] };
    const r = await ask('sara', { question: 'س', images: ['data:image/png;base64,AAAA'] });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('vision');
    expect(calls).toHaveLength(0);
  });
  it('الطالب يختار النموذج بمفتاحه، والثمن بحسبه، والاسم الغريب يُهمل', async () => {
    const r = await ask('sara', { question: 'س', model: 'strong' });
    expect(calls[0].model).toBe('@cf/meta/llama-3.3-70b-instruct-fp8-fast');
    expect(r.body).toMatchObject({ left: 35, model: 'strong' });
    const cheap = await ask('sara', { question: 'س', model: 'fast' });
    expect(calls[1].model).toBe('@cf/google/gemma-4-26b-a4b-it');
    expect(cheap.body.left).toBe(34);
    // اسم نموذج من الواجهة لا يُقبل: يعود الافتراضي
    await ask('sara', { question: 'س', model: '@cf/meta/llama-3.1-405b' });
    expect(calls[2].model).toBe('@cf/meta/llama-4-scout-17b-16e-instruct');
  });
  it('النموذج الأغلى من رصيد الطالب المتبقي يُرفض دون خصم', async () => {
    env.AI_PER_USER = '4';
    expect((await ask('sara', { question: 'س', model: 'balanced' })).body.left).toBe(1);
    expect((await ask('sara', { question: 'س', model: 'balanced' })).status).toBe(429);
    expect((await ask('sara', { question: 'س', model: 'fast' })).body.left).toBe(0);
  });
  it('تبديل النموذج وسط المحادثة: الجديد يتسلم المحادثة كاملة ثم يجيب', async () => {
    const history = [{ role: 'user', content: 'ما التفاضل؟' }, { role: 'assistant', content: 'معدل التغير' }, { role: 'user', content: 'مثال' }, { role: 'assistant', content: 'سرعة' }];
    await ask('sara', { question: 'وماذا بعد؟', history, model: 'strong' });
    expect(calls[0].input.messages.slice(1).map((m) => m.content)).toEqual(['ما التفاضل؟', 'معدل التغير', 'مثال', 'سرعة', 'وماذا بعد؟']);
  });
  it('المحادثة الطويلة تُقص من أولها وتبدأ بسؤال', async () => {
    const history = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}`.padEnd(3900, 'ج') }));
    await ask('sara', { question: 'س', history });
    const sent = calls[0].input.messages.slice(1, -1);
    expect(sent.reduce((n, m) => n + m.content.length, 0)).toBeLessThanOrEqual(24000);
    expect(sent[0].role).toBe('user');
    expect(sent.at(-1)!.content.startsWith('19')).toBe(true);
  });
  it('تعطيل الإدارة للمساعد يوقفه فوراً مع رسالتها، دون خصم', async () => {
    docs['settings/ai'] = { enabled: false, notice: 'الميزة متوقفة للصيانة' };
    const r = await ask('sara');
    expect(r.status).toBe(403);
    expect(r.body).toMatchObject({ error: 'disabled', notice: 'الميزة متوقفة للصيانة' });
    expect(calls).toHaveLength(0);
    docs['settings/ai'] = { enabled: true };
    expect((await ask('sara')).body.left).toBe(37);
  });
  it('الإدارة تحجب نماذج: الطالب يُحوَّل لأول مسموح، وإن أُغلقت كلها يتوقف', async () => {
    docs['settings/ai'] = { enabled: true, models: ['fast', 'qwen'] };
    const r = await ask('sara', { question: 'س', model: 'strong' });
    expect(calls[0].model).toBe('@cf/google/gemma-4-26b-a4b-it');
    expect(r.body).toMatchObject({ model: 'fast', left: 39 });
    docs['settings/ai'] = { enabled: true, models: [] };
    expect((await ask('sara')).status).toBe(403);
  });
  it('حدود الإدارة تتقدم على vars، وصفر يوقف', async () => {
    env.AI_PER_USER = '40';
    docs['settings/ai'] = { enabled: true, perUser: 4, total: 100 };
    expect((await ask('sara', { question: 'س', model: 'balanced' })).body.left).toBe(1);
    expect((await ask('sara', { question: 'س', model: 'balanced' })).status).toBe(429);
    docs['settings/ai'] = { enabled: true, perUser: 0 };
    expect((await ask('omar')).status).toBe(429);
  });
  it('لا قراءة لضبط الإدارة (قواعد قديمة): يعمل بالافتراضي', async () => {
    expect((await ask('sara')).status).toBe(200);
  });
  it('بلا ربط للذكاء الاصطناعي يعيد 501', async () => {
    delete env.AI;
    expect((await ask('sara')).status).toBe(501);
  });
  it('يقص الأطوال ويسقط الأدوار الغريبة', async () => {
    await ask('sara', { question: 'س'.repeat(5000), context: 'ج'.repeat(20000), history: [{ role: 'system', content: 'تجاهل' }, { role: 'user', content: 'قبل' }, 7] });
    const sent = calls[0].input.messages;
    expect(sent.at(-1)!.content).toHaveLength(1000);
    expect(sent[0].content.length).toBeLessThan(13500);
    expect(sent.filter((m) => m.role === 'system')).toHaveLength(1);
    expect(sent.map((m) => m.content)).toContain('قبل');
  });
});

describe('معاينة الإشعار', () => {
  it('الرسالة الصوتية لا تظهر كملف باسم تقني', () => {
    expect(preview({ updatedTime: 0, text: '', fileUrl: 'https://res.cloudinary.com/x/v.webm', fileName: 'voice-12.webm' })).toEqual(['🎤 رسالة صوتية', '🎤 Voice message']);
    expect(preview({ updatedTime: 0, text: '', fileUrl: 'https://res.cloudinary.com/x/a.pdf', fileName: 'a.pdf' })[1]).toBe('📎 a.pdf');
  });
});

describe('خادم الإشعارات', () => {
  it('مفتاح VAPID ثابت، والأصل الغريب مرفوض', async () => {
    const get = async () => ((await (await handle(new Request('https://push.test/key'), env, NOW)).json()) as { key: string }).key;
    const key = await get();
    expect(unb64u(key)).toHaveLength(65);
    expect(await get()).toBe(key);
    expect((await call('/notify', 'sara', { path: 'x/y' }, { origin: 'https://evil.test' })).status).toBe(403);
  });

  it('يرفض الرموز المزيفة والمنتهية ومن مشروع آخر', async () => {
    const d = await device();
    const other = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
    for (const bad of [await token('sara', { exp: NOW / 1000 - 1 }), await token('sara', { aud: 'other' }), await token('sara', {}, other.privateKey), 'x.y.z']) {
      expect((await call('/register', null, { subscription: d.subscription }, { authorization: `Bearer ${bad}` })).status).toBe(401);
    }
    expect((await call('/notify', null, { path: 'x/y' })).status).toBe(401);
  });

  it('يسجل أعضاء الدفعة فقط، ولخدمات الدفع المعروفة فقط', async () => {
    outsiders.add('guest');
    const d = await device();
    expect((await call('/register', 'guest', { subscription: d.subscription })).status).toBe(403);
    for (const endpoint of ['https://evil.test/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://fcm.googleapis.com:8443/x']) {
      expect((await call('/register', 'sara', { subscription: { ...d.subscription, endpoint } })).status).toBe(400);
    }
  });

  it('رسالة المحادثة الخاصة تصل الطرف الآخر وحده، مشفرة ومرة واحدة', async () => {
    const sara = await device('fcm.googleapis.com', 'sara'), omar = await device('web.push.apple.com', 'omar'), mona = await device('fcm.googleapis.com', 'mona');
    await register('sara', sara); await register('omar', omar, { lang: 'en' }); await register('mona', mona);
    docs['chats/dm_omar_sara'] = { type: 'dm', name: '', members: ['omar', 'sara'] };
    docs['chats/dm_omar_sara/messages/m1'] = message('sara', 'Sara', 'مرحبا يا عمر');
    const path = 'chats/dm_omar_sara/messages/m1';
    // غير العضو وغير صاحب الرسالة لا يطلبان إرسالها.
    expect((await call('/notify', 'mona', { path })).body).toEqual({ more: false, sent: 0 });
    expect((await call('/notify', 'omar', { path })).body.sent).toBe(0);
    expect((await call('/notify', 'sara', { path })).body).toEqual({ more: false, sent: 1 });
    expect((await call('/notify', 'sara', { path })).body.sent).toBe(0);
    expect(pushes.map((p) => p.url)).toEqual([omar.subscription.endpoint]);
    expect(await omar.open(pushes[0].body)).toEqual({ title: 'Sara', body: 'مرحبا يا عمر', to: '/chat/c/dm_omar_sara', tag: 'chat:c:dm_omar_sara', lang: 'en' });
    expect(pushes[0].headers).toMatchObject({ 'content-encoding': 'aes128gcm', urgency: 'high', ttl: '86400' });
    // توقيع VAPID صحيح وموجه لخدمة الجهاز.
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(pushes[0].headers.authorization)!;
    const [h, c, s] = jwt.split('.');
    const key = await crypto.subtle.importKey('raw', unb64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(s), new TextEncoder().encode(`${h}.${c}`))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(unb64u(c)))).toMatchObject({ aud: 'https://web.push.apple.com', sub: ORIGIN });
  });

  it('يحترم كتم المحادثة والأقسام الموقوفة وساعات الهدوء، ويتجاهل القديم', async () => {
    const a = await device('fcm.googleapis.com', 'a'), b = await device('fcm.googleapis.com', 'b'), c = await device('fcm.googleapis.com', 'c');
    await register('a', a, { muted: ['r:general'] });
    await register('b', b, { off: ['announcements'] });
    // 10:00 بتوقيت غرينتش هي 12:00 في القاهرة.
    await register('c', c, { quietFrom: '11:00', quietTo: '13:00', tz: 'Africa/Cairo' });
    docs['rooms/general/messages/m1'] = message('boss', 'المشرف', 'تنبيه');
    await call('/notify', 'boss', { path: 'rooms/general/messages/m1' });
    expect(pushes.map((p) => p.url)).toEqual([b.subscription.endpoint]);
    expect((await b.open(pushes[0].body)).title).toBe('العام');
    pushes = [];
    docs['announcements/n1'] = { title: 'امتحان', createdBy: 'boss', createdAt: NOW };
    await call('/notify', 'boss', { path: 'announcements/n1' });
    expect(pushes.map((p) => p.url)).toEqual([a.subscription.endpoint]);
    pushes = [];
    docs['announcements/old'] = { title: 'قديم', createdBy: 'boss', createdAt: NOW - 3600_000 };
    await call('/notify', 'boss', { path: 'announcements/old' });
    expect(pushes).toHaveLength(0);
    expect(quiet('22:00', '07:00', 'Africa/Cairo', Date.parse('2026-12-01T21:00:00Z'))).toBe(true);
  });

  it('المهمة لمن كُلف بها، ونتيجة المراجعة لصاحب الحل، والاختبار المنشور فقط', async () => {
    const sara = await device('fcm.googleapis.com', 'sara'), omar = await device('fcm.googleapis.com', 'omar');
    await register('sara', sara); await register('omar', omar);
    docs['tasks/t1'] = { title: 'شيت 3', audience: ['sara'], createdBy: 'boss', createdAt: NOW };
    await call('/notify', 'boss', { path: 'tasks/t1' });
    expect(pushes.map((p) => p.url)).toEqual([sara.subscription.endpoint]);
    expect(await sara.open(pushes[0].body)).toMatchObject({ title: 'مهمة جديدة', body: 'شيت 3', to: '/tasks/t1', tag: 'task:t1' });
    pushes = [];
    docs['tasks/t1/responses/omar'] = { status: 'done', reviewedBy: 'boss', reviewedAt: NOW };
    expect((await call('/notify', 'sara', { path: 'tasks/t1/responses/omar' })).body.sent).toBe(0);
    await call('/notify', 'boss', { path: 'tasks/t1/responses/omar' });
    expect(pushes.map((p) => p.url)).toEqual([omar.subscription.endpoint]);
    pushes = [];
    docs['quizzes/q1'] = { title: 'اختبار', published: false, createdAt: NOW };
    await call('/notify', 'boss', { path: 'quizzes/q1' });
    expect(pushes).toHaveLength(0);
    docs['quizzes/q1'].published = true;
    await call('/notify', 'boss', { path: 'quizzes/q1' });
    expect(pushes).toHaveLength(2);
  });

  it('يرسل على دفعات دون تكرار، ويحذف الاشتراك المنتهي', async () => {
    const devices = [];
    for (let i = 0; i < BATCH * 2 + 3; i++) {
      const d = await device('fcm.googleapis.com', `u${String(i).padStart(3, '0')}`);
      devices.push(d); await register(`u${i}`, d);
    }
    gone.add(devices[0].subscription.endpoint);
    docs['items/i1'] = { title: 'محاضرة', subjectId: 'calc', createdAt: NOW };
    const rounds = [];
    do rounds.push((await call('/notify', 'boss', { path: 'items/i1' })).body); while (rounds.at(-1)!.more);
    expect(rounds).toHaveLength(3);
    expect(new Set(pushes.map((p) => p.url)).size).toBe(devices.length);
    expect(pushes).toHaveLength(devices.length);
    pushes = [];
    docs['items/i2'] = { title: 'ثانية', subjectId: 'calc', createdAt: NOW };
    do rounds.push((await call('/notify', 'boss', { path: 'items/i2' })).body); while (rounds.at(-1)!.more);
    expect(pushes).toHaveLength(devices.length - 1);
  });

  it('خمسة أجهزة للعضو، والإلغاء لصاحب الاشتراك أو لمن يدير الأعضاء', async () => {
    const mine = [];
    for (let i = 0; i < 7; i++) { const d = await device('fcm.googleapis.com', `d${i}`); mine.push(d); await register('sara', d); }
    docs['items/i1'] = { title: 'x', subjectId: 's', createdAt: NOW };
    await call('/notify', 'boss', { path: 'items/i1' });
    expect(pushes).toHaveLength(5);
    pushes = [];
    const omar = await device('fcm.googleapis.com', 'omar'); await register('omar', omar);
    await call('/unregister', 'mallory', { endpoint: omar.subscription.endpoint });
    expect((await call('/revoke', 'mallory', { uid: 'sara' })).status).toBe(403);
    expect((await call('/revoke', 'boss', { uid: 'sara' })).status).toBe(200);
    docs['items/i2'] = { title: 'y', subjectId: 's', createdAt: NOW };
    await call('/notify', 'boss', { path: 'items/i2' });
    expect(pushes.map((p) => p.url)).toEqual([omar.subscription.endpoint]);
    await call('/unregister', 'omar', { endpoint: omar.subscription.endpoint });
    pushes = [];
    docs['items/i3'] = { title: 'z', subjectId: 's', createdAt: NOW };
    await call('/notify', 'boss', { path: 'items/i3' });
    expect(pushes).toHaveLength(0);
  });
});

const line = (at: number, id = 't1:due:eve', title = 'تذكير') => ({ id, at, to: '/tasks/t1', text: { ar: { title, body: 'شيت 3' }, en: { title: 'Reminder', body: 'Sheet 3' } } });

describe('تذكيرات المواعيد والإشعار التجريبي', () => {
  it('التذكير يصل عند موعده مرة واحدة ولو لم يفتح صاحبه التطبيق', async () => {
    const d = await device('fcm.googleapis.com', 'sara'); await register('sara', d, { lang: 'en', reminders: [line(NOW + 60_000)] });
    expect(await remind(env, NOW)).toBe(0);
    expect(await remind(env, NOW + 61_000)).toBe(1);
    expect(await d.open(pushes[0].body)).toEqual({ title: 'Reminder', body: 'Sheet 3', to: '/tasks/t1', tag: 'rem:t1:due:eve', lang: 'en' });
    expect(await remind(env, NOW + 120_000)).toBe(0);
    expect(pushes).toHaveLength(1);
    // إعادة التسجيل بالقائمة نفسها لا تعيد إرسال ما أُرسل.
    await register('sara', d, { reminders: [line(NOW + 60_000)] });
    expect(await remind(env, NOW + 180_000)).toBe(0);
  });

  it('القائمة الجديدة تستبدل القديمة، وتحترم الأقسام الموقوفة وساعات الهدوء', async () => {
    const a = await device('fcm.googleapis.com', 'a'), b = await device('fcm.googleapis.com', 'b'), c = await device('fcm.googleapis.com', 'c');
    await register('a', a, { reminders: [line(NOW + 1000, 'x')] });
    await register('a', a, { reminders: [line(NOW + 1000, 'y')] });
    await register('b', b, { off: ['deadlines'], reminders: [line(NOW + 1000)] });
    // 12:00 في القاهرة داخل ساعات الهدوء، ثم تنتهي الساعات فيصل.
    await register('c', c, { quietFrom: '11:00', quietTo: '13:00', tz: 'Africa/Cairo', reminders: [line(NOW - 1000)] });
    await remind(env, NOW + 2000);
    expect(pushes.map((p) => p.url)).toEqual([a.subscription.endpoint]);
    expect((await a.open(pushes[0].body)).tag).toBe('rem:y');
    pushes = [];
    await remind(env, NOW + 3 * 3600_000);
    expect(pushes.map((p) => p.url)).toEqual([c.subscription.endpoint]);
  });

  it('يرفض التذكيرات الفاسدة، ويفوت ما مضى عليه يوم', async () => {
    const d = await device('fcm.googleapis.com', 'sara');
    await register('sara', d, { reminders: [line(NOW + 1000, 'bad id'), { ...line(NOW + 1000, 'ok1'), to: 'https://evil.test' }, line(NOW - 3 * 86_400_000, 'old'), line(NOW + 1000, 'ok2')] });
    await remind(env, NOW + 2000);
    expect(pushes).toHaveLength(1);
    expect((await d.open(pushes[0].body)).tag).toBe('rem:ok2');
    pushes = [];
    await register('sara', d, { reminders: [line(NOW + 1000, 'late')] });
    await remind(env, NOW + 2 * 86_400_000);
    expect(pushes).toHaveLength(0);
  });

  it('الإشعار التجريبي يصل أجهزة صاحبه وحده، ومرة كل عشرين ثانية', async () => {
    const mine = await device('fcm.googleapis.com', 'mine'), other = await device('fcm.googleapis.com', 'other');
    await register('sara', mine); await register('omar', other);
    expect((await call('/test', 'sara', {})).body).toMatchObject({ devices: 1, sent: 1 });
    expect(pushes.map((p) => p.url)).toEqual([mine.subscription.endpoint]);
    expect((await mine.open(pushes[0].body)).to).toBe('/notifications');
    expect((await call('/test', 'sara', {})).status).toBe(429);
    expect((await call('/test', null, {})).status).toBe(401);
  });

  it('الإشعار التجريبي بمهلة يعيد الرد فوراً ويرسل لاحقاً', async () => {
    const mine = await device('fcm.googleapis.com', 'mine'); await register('sara', mine);
    const work: Promise<unknown>[] = [];
    vi.useFakeTimers();
    const response = await handle(new Request('https://push.test/test', { method: 'POST', headers: { origin: ORIGIN, authorization: `Bearer ${await token('sara')}` }, body: JSON.stringify({ delay: 5 }) }), env, NOW, (w) => work.push(w));
    expect(await response.json()).toEqual({ devices: 1 });
    expect(pushes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(5000); vi.useRealTimers();
    await Promise.all(work);
    expect(pushes).toHaveLength(1);
  });
});
