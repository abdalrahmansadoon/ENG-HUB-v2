/**
 * خادم إشعارات ENG HUB على Cloudflare Workers.
 * لا يحمل أي مفتاح لمشروع Firebase: يقرأ ما يرسل عنه برمز العضو الذي طلب الإرسال،
 * ويولّد مفاتيح VAPID بنفسه ويحفظها في قاعدته.
 */
import { encrypt, newVapidKeys, unb64u, vapidHeader } from './crypto';
import { firestore, verifyToken } from './google';
import { noticeFor, type Lang, type Notice } from './events';
import { allowed, call as callAi, cleanAsk, FALLBACK, MODELS, PER_USER, pick, readConfig, relay, TOTAL, textOf, type AiBinding } from './ai';

interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }
export interface Env { DB: Database; FIREBASE_PROJECT: string; APP_ORIGIN: string; AI?: AiBinding; AI_MODEL?: string; AI_PER_USER?: string; AI_TOTAL?: string }

/** ما يرسل في طلب واحد: خطة Cloudflare المجانية تحد وقت المعالجة والطلبات الخارجية، فيكمل الموقع على دفعات. */
export const BATCH = 10;
const DAY = 86_400_000;
const EXPIRY = 30 * DAY;
const DEVICES = 5;
const CATEGORIES = ['tasks', 'deadlines', 'reviews', 'content', 'announcements'];
/** خدمات الدفع المعروفة فقط، حتى لا يُستعمل الخادم لإرسال طلبات إلى أي عنوان. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

const ready = new WeakMap<Database, Promise<unknown>>();
function schema(db: Database) {
  let done = ready.get(db);
  if (!done) {
    done = db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, off TEXT NOT NULL, muted TEXT NOT NULL, quiet_from TEXT NOT NULL, quiet_to TEXT NOT NULL, tz TEXT NOT NULL, lang TEXT NOT NULL, updated INTEGER NOT NULL)'),
      db.prepare('CREATE INDEX IF NOT EXISTS subs_uid ON subs (uid)'),
      db.prepare('CREATE TABLE IF NOT EXISTS sent (id TEXT PRIMARY KEY, cursor TEXT NOT NULL, done INTEGER NOT NULL, author TEXT NOT NULL, at INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS vapid (id INTEGER PRIMARY KEY, jwk TEXT NOT NULL, public TEXT NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS reminders (uid TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, text TEXT NOT NULL, dest TEXT NOT NULL, PRIMARY KEY (uid, id))'),
      db.prepare('CREATE INDEX IF NOT EXISTS reminders_at ON reminders (at)'),
      db.prepare('CREATE TABLE IF NOT EXISTS ai_usage (uid TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (uid, day))'),
    ]).catch((e) => { ready.delete(db); throw e; });
    ready.set(db, done);
  }
  return done;
}

async function vapid(db: Database) {
  const read = () => db.prepare('SELECT jwk, public FROM vapid WHERE id = 1').first<{ jwk: string; public: string }>();
  let row = await read();
  if (!row) {
    const made = await newVapidKeys();
    // طلبان معاً: يثبت الأول ويقرأ الاثنان المفتاح نفسه.
    await db.prepare('INSERT OR IGNORE INTO vapid (id, jwk, public) VALUES (1, ?, ?)').bind(JSON.stringify(made.jwk), made.publicKey).run();
    row = (await read())!;
  }
  return { jwk: JSON.parse(row.jwk) as JsonWebKey, publicKey: row.public };
}

function validSubscription(s: unknown): s is { endpoint: string; keys: { p256dh: string; auth: string } } {
  try {
    const { endpoint, keys } = s as { endpoint: string; keys: { p256dh: string; auth: string } };
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.test(url.hostname) && endpoint.length <= 1000
      && unb64u(keys.p256dh).length === 65 && unb64u(keys.auth).length === 16;
  } catch { return false; }
}

const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, max) : []);
const clock = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
function zone(v: unknown) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: String(v) }).resolvedOptions().timeZone; } catch { return 'Africa/Cairo'; }
}
export function quiet(from: string, to: string, tz: string, now: number) {
  if (!from || !to || from === to) return false;
  const at = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return from < to ? at >= from && at < to : at >= from || at < to;
}

interface Sub { endpoint: string; p256dh: string; auth: string; quiet_from: string; quiet_to: string; tz: string; lang: Lang }

async function deliver(env: Env, notice: Notice, now: number) {
  const db = env.DB;
  const find = () => db.prepare('SELECT cursor, done, author FROM sent WHERE id = ?').bind(notice.key).first<{ cursor: string; done: number; author: string }>();
  let row = await find();
  if (!row) {
    await db.prepare("INSERT OR IGNORE INTO sent (id, cursor, done, author, at) VALUES (?, '', 0, ?, ?)").bind(notice.key, notice.author, now).run();
    row = (await find())!;
  }
  if (row.done) return { more: false, sent: 0 };

  const { results } = await db.prepare(
    `SELECT endpoint, p256dh, auth, quiet_from, quiet_to, tz, lang FROM subs
     WHERE endpoint > ?1 AND uid != ?2 AND updated > ?3
       AND (?4 = '' OR uid IN (SELECT value FROM json_each(?4)))
       AND NOT EXISTS (SELECT 1 FROM json_each(subs.off) WHERE value = ?5)
       AND NOT EXISTS (SELECT 1 FROM json_each(subs.muted) WHERE value = ?6)
     ORDER BY endpoint LIMIT ?7`,
  ).bind(row.cursor, row.author, now - EXPIRY, notice.only ? JSON.stringify(notice.only) : '', notice.category, notice.conv ?? '', BATCH).all<Sub>();

  const more = results.length === BATCH;
  // نحجز الدفعة قبل إرسالها: طلبان متزامنان لا يرسلان الدفعة نفسها.
  const claim = await db.prepare('UPDATE sent SET cursor = ?, done = ? WHERE id = ? AND cursor = ? AND done = 0')
    .bind(results.at(-1)?.endpoint ?? row.cursor, more ? 0 : 1, notice.key, row.cursor).run();
  if (!claim.meta.changes) return { more: true, sent: 0 };

  const sent = await sendAll(env, results.filter((s) => !quiet(s.quiet_from, s.quiet_to, s.tz, now)), notice.text, notice.to, notice.tag, notice.category === 'chat' ? 'high' : 'normal', now);
  return { more, sent };
}

/** يرسل إشعاراً واحداً إلى أجهزة، ويحذف ما انتهى اشتراكه. يعيد عدد ما قبلته خدمة الدفع. */
async function sendAll(env: Env, subs: Sub[], text: Notice['text'], to: string, tag: string, urgency: 'high' | 'normal', now: number) {
  const db = env.DB;
  if (!subs.length) return 0;
  const keys = await vapid(db);
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const lang: Lang = s.lang === 'en' ? 'en' : 'ar';
      const payload = JSON.stringify({ ...text[lang], to, tag, lang });
      const response = await fetch(s.endpoint, {
        method: 'POST',
        headers: {
          authorization: await vapidHeader(s.endpoint, env.APP_ORIGIN, keys, now),
          'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
          ttl: String(86_400), urgency,
        },
        body: await encrypt(payload, s.p256dh, s.auth),
      });
      if (response.ok) sent++;
      // الاشتراك انتهى.
      else if (response.status === 404 || response.status === 410) await db.prepare('DELETE FROM subs WHERE endpoint = ?').bind(s.endpoint).run();
      else console.warn('push', response.status, new URL(s.endpoint).hostname);
    } catch (error) { console.warn('push', String(error)); }
  }));
  return sent;
}

const SUB_COLUMNS = 'endpoint, p256dh, auth, quiet_from, quiet_to, tz, lang';
const MAX_REMINDERS = 30;
/** أقصى ما تبقى فيه التذكيرات المعلقة: بعده يفوت وقتها. */
const GRACE = DAY;

interface Reminder { id: string; at: number; text: Notice['text']; to: string }
function reminders(v: unknown, now: number): Reminder[] {
  if (!Array.isArray(v)) return [];
  const line = (x: unknown) => { const o = x as { title?: unknown; body?: unknown }; return typeof o?.title === 'string' && typeof o?.body === 'string' && o.title.length <= 100 && o.body.length <= 200 ? { title: o.title, body: o.body } : null; };
  const out: Reminder[] = [];
  for (const r of v.slice(0, MAX_REMINDERS)) {
    const { id, at, text, to } = (r ?? {}) as { id?: unknown; at?: unknown; text?: { ar?: unknown; en?: unknown }; to?: unknown };
    const ar = line(text?.ar), en = line(text?.en);
    if (typeof id !== 'string' || !/^[\w:.-]{1,120}$/.test(id) || typeof at !== 'number' || !Number.isFinite(at)) continue;
    if (at < now - GRACE || at > now + 31 * DAY || !ar || !en || typeof to !== 'string' || !/^\/[\w/.-]{0,200}$/.test(to)) continue;
    out.push({ id, at: Math.round(at), text: { ar, en }, to });
  }
  return out;
}

/** تذكيرات المواعيد: يستدعيها المؤقت كل دقيقة، فتصل ولو لم يُفتح التطبيق منذ أيام. */
export async function remind(env: Env, now = Date.now()) {
  await schema(env.DB);
  const db = env.DB;
  await db.prepare('DELETE FROM reminders WHERE at < ?').bind(now - GRACE).run();
  const { results } = await db.prepare('SELECT uid, id, text, dest FROM reminders WHERE at <= ? ORDER BY at LIMIT 50').bind(now).all<{ uid: string; id: string; text: string; dest: string }>();
  let sent = 0;
  for (const r of results) {
    if (sent >= BATCH) break;
    const drop = () => db.prepare('DELETE FROM reminders WHERE uid = ? AND id = ?').bind(r.uid, r.id).run();
    const { results: subs } = await db.prepare(
      `SELECT ${SUB_COLUMNS} FROM subs WHERE uid = ? AND updated > ? AND NOT EXISTS (SELECT 1 FROM json_each(subs.off) WHERE value = 'deadlines')`,
    ).bind(r.uid, now - EXPIRY).all<Sub>();
    if (!subs.length) { await drop(); continue; }
    const awake = subs.filter((s) => !quiet(s.quiet_from, s.quiet_to, s.tz, now));
    // ساعات الهدوء: يبقى التذكير حتى تنتهي، أو يفوت بعد يوم.
    if (!awake.length) continue;
    const claim = await db.prepare("INSERT OR IGNORE INTO sent (id, cursor, done, author, at) VALUES (?, '', 1, ?, ?)").bind(`rem:${r.uid}:${r.id}`, r.uid, now).run();
    await drop();
    if (!claim.meta.changes) continue;
    await sendAll(env, awake, JSON.parse(r.text) as Notice['text'], r.dest, `rem:${r.id}`, 'normal', now);
    sent++;
  }
  return sent;
}

export async function handle(request: Request, env: Env, now = Date.now(), defer: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  const cors = {
    'access-control-allow-origin': env.APP_ORIGIN, 'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400', vary: 'origin',
  };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const route = new URL(request.url).pathname;
  const origin = request.headers.get('origin');
  if (origin && origin !== env.APP_ORIGIN) return reply({ error: 'origin' }, 403);

  await schema(env.DB);
  if (request.method === 'GET' && route === '/key') return reply({ key: (await vapid(env.DB)).publicKey });
  if (request.method === 'GET' && route === '/') return reply({ ok: true, service: 'enghub-push' });
  if (request.method !== 'POST') return reply({ error: 'not-found' }, 404);

  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  const uid = token ? await verifyToken(token, env.FIREBASE_PROJECT, now) : null;
  if (!uid) return reply({ error: 'auth' }, 401);
  const raw = await request.text();
  // صور المساعد تجعل طلب /ask أكبر من غيره.
  if (raw.length > (route === '/ask' ? 1_500_000 : 80_000)) return reply({ error: 'too-large' }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw) ?? {}; } catch { return reply({ error: 'json' }, 400); }
  const db = firestore(env.FIREBASE_PROJECT, token);

  if (route === '/register') {
    const sub = body.subscription;
    if (!validSubscription(sub)) return reply({ error: 'subscription' }, 400);
    // المواد يقرؤها أعضاء الدفعة وحدهم: الموقوف وغير المقبول لا يسجل جهازاً.
    if (!(await db.canList('subjects'))) {
      await env.DB.prepare('DELETE FROM subs WHERE uid = ?').bind(uid).run();
      return reply({ error: 'member' }, 403);
    }
    await env.DB.prepare(
      `INSERT INTO subs (endpoint, uid, p256dh, auth, off, muted, quiet_from, quiet_to, tz, lang, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT(endpoint) DO UPDATE SET uid = ?2, p256dh = ?3, auth = ?4, off = ?5, muted = ?6, quiet_from = ?7, quiet_to = ?8, tz = ?9, lang = ?10, updated = ?11`,
    ).bind(sub.endpoint, uid, sub.keys.p256dh, sub.keys.auth, JSON.stringify(strings(body.off, 10).filter((c) => CATEGORIES.includes(c))),
      JSON.stringify(strings(body.muted, 300)), clock(body.quietFrom), clock(body.quietTo), zone(body.tz), body.lang === 'en' ? 'en' : 'ar', now).run();
    // التذكيرات تُستبدل كلها: ما حُذف من مهام العضو لا يصله.
    if (Array.isArray(body.reminders)) {
      const list = reminders(body.reminders, now);
      await env.DB.batch([
        env.DB.prepare('DELETE FROM reminders WHERE uid = ?').bind(uid),
        ...list.map((r) => env.DB.prepare('INSERT OR REPLACE INTO reminders (uid, id, at, text, dest) VALUES (?, ?, ?, ?, ?)').bind(uid, r.id, r.at, JSON.stringify(r.text), r.to)),
      ]);
    }
    await env.DB.prepare('DELETE FROM subs WHERE uid = ?1 AND endpoint NOT IN (SELECT endpoint FROM subs WHERE uid = ?1 ORDER BY updated DESC LIMIT ?2)').bind(uid, DEVICES).run();
    // سجل ما أُرسل يُنظف بعد شهر. الاختبارات تبقى: تعديلها لاحقاً لا يعلنها من جديد.
    await env.DB.prepare("DELETE FROM sent WHERE at < ? AND id NOT LIKE 'quizzes/%'").bind(now - EXPIRY).run();
    await env.DB.prepare('DELETE FROM ai_usage WHERE day < ?').bind(new Date(now - 7 * DAY).toISOString().slice(0, 10)).run();
    return reply({ ok: true });
  }

  if (route === '/test') {
    // إشعار تجريبي لأجهزة صاحب الطلب، بعد مهلة ليغلق التطبيق ويرى أنه يصل وهو مغلق.
    const first = await env.DB.prepare("INSERT OR IGNORE INTO sent (id, cursor, done, author, at) VALUES (?, '', 1, ?, ?)").bind(`test:${uid}:${Math.floor(now / 20_000)}`, uid, now).run();
    if (!first.meta.changes) return reply({ error: 'slow-down' }, 429);
    const { results } = await env.DB.prepare(`SELECT ${SUB_COLUMNS} FROM subs WHERE uid = ? AND updated > ?`).bind(uid, now - EXPIRY).all<Sub>();
    const wait = Math.min(15, Math.max(0, Number(body.delay) || 0)) * 1000;
    const text = { ar: { title: 'إشعار تجريبي', body: 'وصلك هذا والتطبيق مغلق. الإشعارات تعمل على هذا الجهاز.' }, en: { title: 'Test notification', body: 'This reached you while the app was closed. Notifications work on this device.' } };
    const send = async () => { if (wait) await new Promise((r) => setTimeout(r, wait)); return sendAll(env, results, text, '/notifications', 'test', 'high', Date.now()); };
    if (!wait) return reply({ devices: results.length, sent: await send() });
    defer(send());
    return reply({ devices: results.length });
  }

  if (route === '/ask') {
    if (!env.AI) return reply({ error: 'ai-off' }, 501);
    const ask = cleanAsk(body);
    if (!ask) return reply({ error: 'question' }, 400);
    // أعضاء الدفعة وحدهم، كما في التسجيل.
    if (!(await db.canList('subjects'))) return reply({ error: 'member' }, 403);
    const day = new Date(now).toISOString().slice(0, 10);
    // ضبط الإدارة يُقرأ بصلاحية الطالب نفسه (لا مفاتيح عند الخادم)، ويسري فوراً دون نشر.
    const config = readConfig(await db.get('settings/ai').catch(() => null));
    if (!config.enabled) return reply({ error: 'disabled', notice: config.notice }, 403);
    const each = config.perUser ?? (Number(env.AI_PER_USER) || PER_USER), all = config.total ?? (Number(env.AI_TOTAL) || TOTAL);
    let chosen = allowed(pick(body.model, env.AI_MODEL), config.models);
    if (!chosen) return reply({ error: 'disabled', notice: config.notice }, 403);
    // النماذج التي لا ترى الصور تُستبدل بأول نموذج يراها وتسمح به الإدارة.
    if (ask.images.length && !MODELS[chosen.key]?.vision) {
      const key = ['balanced', 'fast'].find((k) => MODELS[k].vision && (!config.models || config.models.includes(k)));
      if (!key) return reply({ error: 'vision' }, 400);
      chosen = { key, ...MODELS[key] };
    }
    if (each < 1 || all < 1) return reply({ error: 'limit', limit: each }, 429);
    // الثمن نقاط بحسب النموذج. العدّ يسبق الاستدعاء: لا يُخصم رصيد لمن تجاوز حده، والإجمالي يحمي الرصيد المجاني كله.
    const cost = Math.min(chosen.weight, each, all);
    const take = (who: string, cap: number) => env.DB.prepare('INSERT INTO ai_usage (uid, day, n) VALUES (?1, ?2, ?4) ON CONFLICT(uid, day) DO UPDATE SET n = n + ?4 WHERE n + ?4 <= ?3').bind(who, day, cap, cost).run();
    if (!(await take('*', all)).meta.changes) return reply({ error: 'busy' }, 503);
    if (!(await take(uid, each)).meta.changes) {
      await env.DB.prepare('UPDATE ai_usage SET n = n - ? WHERE uid = ? AND day = ?').bind(cost, '*', day).run();
      return reply({ error: 'limit', limit: each }, 429);
    }
    const refund = () => env.DB.prepare('UPDATE ai_usage SET n = n - ?1 WHERE uid IN (?2, ?3) AND day = ?4').bind(cost, uid, '*', day).run();
    const left = async () => {
      const used = await env.DB.prepare('SELECT n FROM ai_usage WHERE uid = ? AND day = ?').bind(uid, day).first<{ n: number }>();
      return Math.max(0, each - (used?.n ?? each));
    };
    let result: unknown = null;
    try { result = await callAi(env.AI, chosen.id, ask, body.stream === true); } catch (e) { console.error(e); }
    // النموذج المختار فشل أو لم يكتب جواباً (يستهلك حصته في التفكير مثلاً): نجرب الاحتياطي مرة واحدة.
    const rescue = async () => {
      console.error('empty answer from', chosen.id);
      if (chosen.id === FALLBACK || !env.AI) return '';
      try { return textOf(await callAi(env.AI, FALLBACK, ask, false)); } catch (e) { console.error(e); return ''; }
    };
    if (body.stream === true) {
      // بث: يصل الجواب قطعاً فلا ينتظر الطالب اكتماله. الخطأ بعد البدء يصل حدثاً أخيراً.
      const stream = relay(result, async (text) => {
        if (text) return { left: await left(), model: chosen.key };
        const late = await rescue();
        if (late) return { left: await left(), late, model: 'fast' };
        await refund();
        return { error: 'model' };
      });
      return new Response(stream, { headers: { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
    }
    let model = chosen.key, answer = textOf(result);
    if (!answer) { answer = await rescue(); model = 'fast'; }
    if (!answer) {
      // فشل النموذج: تُعاد النقاط ليبقى للطالب رصيده.
      await refund();
      return reply({ error: 'model' }, 502);
    }
    return reply({ answer, left: await left(), model });
  }

  if (route === '/unregister') {
    await env.DB.prepare('DELETE FROM subs WHERE endpoint = ? AND uid = ?').bind(String(body.endpoint ?? ''), uid).run();
    return reply({ ok: true });
  }

  if (route === '/revoke') {
    // قائمة الأعضاء لا يسردها إلا من يديرهم.
    if (!(await db.canList('members'))) return reply({ error: 'permission' }, 403);
    await env.DB.prepare('DELETE FROM subs WHERE uid = ?').bind(String(body.uid ?? '')).run();
    return reply({ ok: true });
  }

  if (route === '/notify') {
    const path = typeof body.path === 'string' && body.path.length <= 600 ? body.path : '';
    const notice = path ? await noticeFor(path, uid, db, now) : null;
    return notice ? reply(await deliver(env, notice, now)) : reply({ more: false, sent: 0 });
  }
  return reply({ error: 'not-found' }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    const done = handle(request, env, Date.now(), (work) => ctx.waitUntil(work.catch((e) => console.error(e)))).catch((error) => {
      console.error(error);
      return new Response('{"error":"server"}', { status: 500, headers: { 'access-control-allow-origin': env.APP_ORIGIN, 'content-type': 'application/json' } });
    });
    // يكتمل الإرسال ولو أغلق المرسل صفحته قبل وصول الرد.
    ctx.waitUntil(done);
    return done;
  },
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    ctx.waitUntil(remind(env).catch((error) => console.error(error)));
  },
};
