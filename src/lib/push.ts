/**
 * إشعارات تصل والموقع مغلق (Web Push) عبر خادم صغير على Cloudflare (push-worker/).
 * الجهاز يسجل اشتراكه، ومن ينشر شيئاً يطلب من الخادم إبلاغ أصحابه. دون عنوان خادم يبقى كل هذا ساكناً.
 */
import { useSyncExternalStore } from 'react';
import type { Backend, Data } from '../data/store';
import { pushUrl } from './config';
import type { Lang } from './i18n';
import type { NoticeKind } from './notifications';
import type { Reminder } from './reminders';

export type PushStatus = 'unsupported' | 'blocked' | 'ask' | 'off' | 'pending' | 'on' | 'error';
export interface PushPrefs { off: string[]; muted: string[]; quietFrom: string; quietTo: string; lang: Lang; reminders?: Reminder[] }
interface Context { uid: string; token(): Promise<string>; prefs: PushPrefs }

const OFF = 'enghub.push.off';
const SYNC = 'enghub.push.sync';
/** التسجيل يتجدد مرتين يومياً على الأكثر؛ الخادم ينسى الجهاز بعد شهر دون تجديد. */
const AGE = 12 * 3_600_000;
/** سقف الدفعات لحدث واحد (ألف جهاز). */
const ROUNDS = 100;

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* التخزين غير متاح */ }
};

export const pushConfigured = pushUrl !== '';
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
export const pushReady = () => pushConfigured && supported();

let context: Context | null = null;
let status: PushStatus | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const show = (next: PushStatus) => { status = next; listeners.forEach((l) => l()); };

/** الحالة قبل أي محاولة تسجيل، من الإذن واختيار الجهاز. */
function resting(): PushStatus {
  if (!pushReady()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (read(OFF)) return 'off';
  return Notification.permission === 'granted' ? 'pending' : 'ask';
}
export const pushStatus = () => status ?? resting();
export const usePushStatus = () => useSyncExternalStore(subscribe, pushStatus, (): PushStatus => 'unsupported');

/** ما يصل من الخادم لا نكرره بإشعار محلي أثناء فتح الموقع. */
const covered: NoticeKind[] = ['newTask', 'accepted', 'rejected', 'again', 'newItem', 'newQuiz', 'announcement'];
export const pushCovers = (kind: NoticeKind) => pushStatus() === 'on' && covered.includes(kind);

async function call(route: string, token: string, body: Data): Promise<{ more?: boolean; devices?: number }> {
  // keepalive: يكتمل الطلب ولو أُغلقت الصفحة بعد الإرسال مباشرة.
  const response = await fetch(`${pushUrl}${route}`, {
    method: 'POST', keepalive: true, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw Object.assign(new Error(`push ${response.status}`), { status: response.status });
  return response.json() as Promise<{ more?: boolean; devices?: number }>;
}

const wait = (ms: number) => new Promise<undefined>((resolve) => setTimeout(resolve, ms));
const worker = () => Promise.race([navigator.serviceWorker.ready, wait(10_000)]);
const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;
const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a: ArrayBuffer | null, b: Uint8Array) => Boolean(a) && String(new Uint8Array(a!)) === String(b);

// التسجيل والإلغاء بالترتيب، حتى لا يعيد تسجيلٌ متأخر ما أُلغي.
let queue: Promise<unknown> = Promise.resolve();
const enqueue = (step: () => Promise<unknown>) => (queue = queue.then(step).catch((e) => console.warn('push', e)));

async function sync(force: boolean) {
  const ctx = context;
  const rest = resting();
  if (!ctx || rest !== 'pending') { show(rest); return; }
  let known = false;
  try {
    const registration = await worker();
    if (!registration) { show('error'); return; }
    let sub = await registration.pushManager.getSubscription();
    const signature = (endpoint: string) => JSON.stringify([ctx.uid, ctx.prefs, endpoint]);
    const last = JSON.parse(read(SYNC) ?? 'null') as { uid: string; sig: string; at: number } | null;
    known = Boolean(sub) && last?.uid === ctx.uid;
    if (!force && sub && last?.sig === signature(sub.endpoint) && Date.now() - last.at < AGE) { show('on'); return; }
    const response = await fetch(`${pushUrl}/key`);
    if (!response.ok) throw new Error('key');
    const key = bytes(((await response.json()) as { key: string }).key);
    // مفتاح الخادم تغير (أعيد إنشاؤه): نبدأ اشتراكاً جديداً.
    if (sub && !same(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
    if (context === null) return;
    sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    await call('/register', await ctx.token(), { subscription: sub.toJSON(), ...ctx.prefs, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    write(SYNC, JSON.stringify({ uid: ctx.uid, sig: signature(sub.endpoint), at: Date.now() }));
    show('on');
  } catch (error) {
    console.warn('push', error);
    // ليس من أعضاء الدفعة: لا يبقى على جهازه اشتراك.
    if ((error as { status?: number }).status === 403) { await release(); show('error'); return; }
    // دون اتصال: ما سُجل من قبل ما زال يعمل.
    show(known ? 'on' : 'error');
  }
}
export const syncPush = (force = false) => enqueue(() => sync(force));

export function configurePush(next: Context) {
  if (!pushReady()) return;
  context = next;
  void syncPush();
}

/**
 * يطلب من الخادم إشعاراً تجريبياً بعد ثوانٍ، ليغلق التطبيق قبل وصوله.
 * 'old' = خادم لا يعرف هذا الطلب بعد، و'slow' = طلب متكرر، و'none' = لا جهاز مسجل.
 */
export async function testPush(delay = 10): Promise<'sent' | 'old' | 'slow' | 'none' | 'offline'> {
  if (!context) return 'none';
  try {
    await syncPush(true);
    const { devices } = await call('/test', await context.token(), { delay });
    return devices ? 'sent' : 'none';
  } catch (error) {
    const status = (error as { status?: number }).status;
    return status === 404 ? 'old' : status === 429 ? 'slow' : 'offline';
  }
}

/** من زر يضغطه المستخدم: المتصفحات لا تطلب الإذن دون ذلك. */
export async function enablePush() {
  if (!pushReady()) return;
  write(OFF, null);
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permission !== 'granted') { show(resting()); return; }
  show('pending');
  await syncPush(true);
}

async function release(token?: () => Promise<string>) {
  const sub = await current();
  write(SYNC, null);
  if (!sub) return;
  if (token) await Promise.race([token().then((t) => call('/unregister', t, { endpoint: sub.endpoint })).catch(() => {}), wait(3000)]);
  // يكفي لإيقاف الوصول ولو لم يبلغ الخادم: خدمة الدفع ترفض بعدها.
  await sub.unsubscribe();
}

export async function disablePush() {
  write(OFF, '1');
  show('off');
  await enqueue(() => release(context?.token));
}

/** عند الخروج: لا تصل إشعارات هذا الحساب إلى الجهاز بعده. */
export async function detachPush() {
  if (!pushReady()) return;
  const token = context?.token;
  context = null;
  await Promise.race([enqueue(() => release(token)), wait(5000)]);
  status = null;
}
/** بلا حساب (انتهت الجلسة أو أوقف العضو): إلغاء محلي. */
export const forgetPush = () => { if (!pushReady()) return; context = null; void enqueue(() => release()).then(() => { status = null; }); };

/** يمسح من شريط الإشعارات ما قُرئ داخل التطبيق. */
export async function clearNotices(tag: string) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    for (const n of (await registration?.getNotifications({ tag })) ?? []) n.close();
  } catch { /* غير مدعوم */ }
}

type Write = [path: string, data: Data];
/** أي الكتابات حدث جديد يستحق إشعاراً. الخادم يقرأ المستند ويتحقق بنفسه. */
export function pushEvents(writes: Write[]): string[] {
  const found: string[] = [];
  let task = false;
  for (const [path, data] of writes) {
    const p = path.split('/');
    const created = 'createdAt' in data;
    if ((p[0] === 'rooms' || p[0] === 'chats') && p[2] === 'messages' && p.length === 4) { if (created) found.push(path); }
    else if (p[0] === 'tasks' && p.length === 2) {
      // المهمة المتكررة تنشئ نسخاً كثيرة: إشعار واحد يكفي.
      if (created && !task) { found.push(path); task = true; }
    } else if (p[0] === 'tasks' && p[2] === 'responses' && p.length === 4) { if ('reviewedBy' in data) found.push(path); }
    else if ((p[0] === 'announcements' || p[0] === 'items') && p.length === 2) { if (created) found.push(path); }
    else if (p[0] === 'quizzes' && p.length === 2 && data.published === true) found.push(path);
  }
  return found;
}

export async function notifyPush(token: () => Promise<string>, path: string) {
  try {
    for (let round = 0; round < ROUNDS; round++) {
      if (!(await call('/notify', await token(), { path })).more) return;
    }
  } catch (error) { console.warn('push notify', error); }
}

/** يلف طبقة البيانات: كل كتابة ناجحة تبلغ الخادم، دون أن تنتظره الواجهة أو تفشل بسببه. */
export function withPush(backend: Backend): Backend {
  const { store, auth } = backend;
  const token = () => auth.token();
  const revoke = (path: string) => {
    const member = /^members\/([^/]+)$/.exec(path)?.[1];
    if (member) void token().then((t) => call('/revoke', t, { uid: member })).catch((e) => console.warn('push revoke', e));
  };
  const after = (writes: Write[]) => {
    for (const path of pushEvents(writes)) void notifyPush(token, path);
    for (const [path, data] of writes) if (data.status === 'suspended') revoke(path);
  };
  return {
    ...backend,
    store: {
      ...store,
      async add(path, data) { const id = await store.add(path, data); after([[`${path}/${id}`, data]]); return id; },
      async set(path, data) { await store.set(path, data); after([[path, data]]); },
      async update(path, data) { await store.update(path, data); after([[path, data]]); },
      async setMany(entries, options) { await store.setMany(entries, options); after(entries); },
      async remove(path) { await store.remove(path); revoke(path); },
    },
    auth: { ...auth, async signOut() { await detachPush(); await auth.signOut(); } },
  };
}
