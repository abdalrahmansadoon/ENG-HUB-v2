/**
 * خادم إشعارات ENG HUB على Cloudflare Workers.
 * لا يحمل أي مفتاح لمشروع Firebase: يقرأ ما يرسل عنه برمز العضو الذي طلب الإرسال،
 * ويولّد مفاتيح VAPID بنفسه ويحفظها في قاعدته.
 */
import { encrypt, newVapidKeys, unb64u, vapidHeader } from './crypto';
import { firestore, verifyToken } from './google';
import { noticeFor, type Lang, type Notice } from './events';

interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface Database { prepare(sql: string): Statement; batch(statements: Statement[]): Promise<unknown> }
export interface Env { DB: Database; FIREBASE_PROJECT: string; APP_ORIGIN: string }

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

  const keys = await vapid(db);
  let sent = 0;
  await Promise.all(results.filter((s) => !quiet(s.quiet_from, s.quiet_to, s.tz, now)).map(async (s) => {
    try {
      const lang: Lang = s.lang === 'en' ? 'en' : 'ar';
      const payload = JSON.stringify({ ...notice.text[lang], to: notice.to, tag: notice.tag, lang });
      const response = await fetch(s.endpoint, {
        method: 'POST',
        headers: {
          authorization: await vapidHeader(s.endpoint, env.APP_ORIGIN, keys, now),
          'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream',
          ttl: String(86_400), urgency: notice.category === 'chat' ? 'high' : 'normal',
        },
        body: await encrypt(payload, s.p256dh, s.auth),
      });
      if (response.ok) sent++;
      // الاشتراك انتهى.
      else if (response.status === 404 || response.status === 410) await db.prepare('DELETE FROM subs WHERE endpoint = ?').bind(s.endpoint).run();
      else console.warn('push', response.status, new URL(s.endpoint).hostname);
    } catch (error) { console.warn('push', String(error)); }
  }));
  return { more, sent };
}

export async function handle(request: Request, env: Env, now = Date.now()): Promise<Response> {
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
  if (raw.length > 80_000) return reply({ error: 'too-large' }, 413);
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
    await env.DB.prepare('DELETE FROM subs WHERE uid = ?1 AND endpoint NOT IN (SELECT endpoint FROM subs WHERE uid = ?1 ORDER BY updated DESC LIMIT ?2)').bind(uid, DEVICES).run();
    // سجل ما أُرسل يُنظف بعد شهر. الاختبارات تبقى: تعديلها لاحقاً لا يعلنها من جديد.
    await env.DB.prepare("DELETE FROM sent WHERE at < ? AND id NOT LIKE 'quizzes/%'").bind(now - EXPIRY).run();
    return reply({ ok: true });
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
    const done = handle(request, env).catch((error) => {
      console.error(error);
      return new Response('{"error":"server"}', { status: 500, headers: { 'access-control-allow-origin': env.APP_ORIGIN, 'content-type': 'application/json' } });
    });
    // يكتمل الإرسال ولو أغلق المرسل صفحته قبل وصول الرد.
    ctx.waitUntil(done);
    return done;
  },
};
