import { afterEach, describe, expect, it, vi } from 'vitest';
import { serviceWorkerSource } from '../sw.template';
import type { Backend, Store } from '../src/data/store';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });

describe('أحداث الإشعارات', () => {
  it('تلتقط الجديد فقط', async () => {
    const { pushEvents } = await import('../src/lib/push');
    const at = { createdAt: 'now' };
    expect(pushEvents([
      ['rooms/general/messages/m1', { uid: 'u', ...at }],
      ['chats/c/messages/m2', { uid: 'u', ...at }],
      ['announcements/a', at], ['items/i', at],
      ['quizzes/q', { published: true }],
      ['tasks/t/responses/u2', { status: 'done', reviewedBy: 'boss' }],
    ])).toEqual(['rooms/general/messages/m1', 'chats/c/messages/m2', 'announcements/a', 'items/i', 'quizzes/q', 'tasks/t/responses/u2']);
    expect(pushEvents([
      // تعديل وتفاعل ومسودة ورد العضو نفسه ومهمة شخصية: لا إشعار.
      ['rooms/general/messages/m1', { reactions: {} }], ['chats/c/messages/m2', { text: 'x', editedAt: 'now' }],
      ['tasks/t', { title: 'x' }], ['tasks/t/responses/me', { status: 'done' }], ['quizzes/q', { published: false }],
      ['quizzes/q/private/key', { answers: [] }], ['users/u/tasks/t', at], ['tasks/t/comments/c', at], ['announcements/a', { title: 'y' }],
    ])).toEqual([]);
  });
  it('المهمة المتكررة إشعار واحد', async () => {
    const { pushEvents } = await import('../src/lib/push');
    expect(pushEvents([['tasks/a', { createdAt: 1 }], ['tasks/b', { createdAt: 1 }]])).toEqual(['tasks/a']);
  });
});

describe('تغليف طبقة البيانات', () => {
  it('يطلب الإشعار بعد نجاح الكتابة ويكمل الدفعات، ولا يطلبه إن فشلت', async () => {
    vi.stubEnv('VITE_PUSH_URL', 'https://push.test/');
    const calls: { url: string; body: unknown; auth: string }[] = [];
    let rounds = 0;
    vi.stubGlobal('fetch', async (url: string, init: { body: string; headers: Record<string, string> }) => {
      calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization });
      return Response.json({ more: url.endsWith('/notify') && ++rounds < 3 });
    });
    const { withPush } = await import('../src/lib/push');
    let fail = false;
    const write = async () => { if (fail) throw new Error('denied'); };
    const store = { add: async () => { await write(); return 'm9'; }, set: write, update: write, setMany: write, remove: write } as unknown as Store;
    const wrapped = withPush({ demo: false, store, auth: { token: async () => 'T' } } as unknown as Backend).store;
    expect(await wrapped.add('rooms/general/messages', { uid: 'u', createdAt: 'now' })).toBe('m9');
    await vi.waitFor(() => expect(calls).toHaveLength(3));
    expect(calls[0]).toEqual({ url: 'https://push.test/notify', body: { path: 'rooms/general/messages/m9' }, auth: 'Bearer T' });
    calls.length = 0;
    await wrapped.set('members/sara', { status: 'suspended' });
    await vi.waitFor(() => expect(calls).toEqual([{ url: 'https://push.test/revoke', body: { uid: 'sara' }, auth: 'Bearer T' }]));
    calls.length = 0;
    fail = true;
    await expect(wrapped.set('announcements/a', { createdAt: 'now' })).rejects.toThrow('denied');
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([]);
  });
});

describe('عامل الخدمة عند وصول إشعار', () => {
  async function push(payload: unknown, { agent = 'Android', focused = false } = {}) {
    const handlers: Record<string, (e: unknown) => void> = {};
    const shown: [string, Record<string, unknown>][] = [];
    const self = {
      addEventListener: (name: string, fn: (e: unknown) => void) => { handlers[name] = fn; },
      navigator: { userAgent: agent },
      registration: { scope: 'https://app.test/x/', showNotification: async (t: string, o: Record<string, unknown>) => { shown.push([t, o]); } },
      clients: { matchAll: async () => (focused ? [{ focused: true, url: 'https://app.test/x/#/chat' }] : []) },
    };
    new Function('self', 'caches', serviceWorkerSource('v', []))(self, {});
    let done: Promise<unknown> = Promise.resolve();
    handlers.push({ data: { json: () => payload }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    return shown;
  }
  const note = { title: 'سارة', body: 'مرحبا', to: '/chat/c/x', tag: 'chat:c:x', lang: 'ar' };
  it('يعرضه في شريط الإشعارات بوجهته', async () => {
    expect(await push(note)).toEqual([['سارة', expect.objectContaining({ body: 'مرحبا', tag: 'chat:c:x', renotify: true, data: { to: '/chat/c/x' }, badge: './badge-96.png' })]]);
  });
  it('يسكت والتطبيق أمام المستخدم، إلا على iOS الذي يشترط إظهاره', async () => {
    expect(await push(note, { focused: true })).toEqual([]);
    expect(await push(note, { focused: true, agent: 'iPhone' })).toHaveLength(1);
  });
});
