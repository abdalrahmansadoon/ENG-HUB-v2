/** نص عامل الخدمة. يخدم ملفات الموقع نفسه فقط ولا يلمس طلبات Firebase أو Cloudinary. */
export const serviceWorkerSource = (version: string, files: string[]) => `
const PREFIX = 'enghub2-';
const CACHE = PREFIX + '${version}';
const MEDIA = PREFIX + 'media';
const MEDIA_MAX = 150;
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== MEDIA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (event) => { if (event.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // الصور من Cloudinary: من الذاكرة أولاً ثم الشبكة، وتُحفظ عند أول عرض (حد أقصى فنحذف الأقدم).
  if (request.method === 'GET' && url.hostname === 'res.cloudinary.com' && request.destination === 'image') {
    event.respondWith(caches.open(MEDIA).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      // طلب CORS لا يُحسب معتماً (opaque) فلا يستهلك حصة التخزين بمساحة وهمية كبيرة.
      const response = await fetch(request.url, { mode: 'cors' }).catch(() => fetch(request));
      if (response.ok && response.type === 'cors') {
        await cache.put(request, response.clone());
        const keys = await cache.keys();
        if (keys.length > MEDIA_MAX) await cache.delete(keys[0]);
      }
      return response;
    }));
    return;
  }
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!request.url.startsWith(self.registration.scope)) return;
  // الصفحة من الشبكة أولاً لتصل النسخة الأحدث، ومن الذاكرة عند انقطاع الاتصال.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('./index.html', { cacheName: CACHE, ignoreVary: true })));
    return;
  }
  // ignoreVary: طلبات الوحدات تحمل ترويسة Origin التي لم تكن في طلب التخزين.
  event.respondWith(caches.match(request, { cacheName: CACHE, ignoreVary: true }).then((hit) => hit || fetch(request)));
});
self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json() || {}; } catch (error) {}
  const show = () => self.registration.showNotification(String(n.title || 'ENG HUB'), {
    body: String(n.body || ''), tag: n.tag || undefined, renotify: Boolean(n.tag), data: { to: n.to },
    icon: './icon-192.png', badge: './badge-96.png', dir: 'auto', lang: n.lang === 'en' ? 'en' : 'ar',
  });
  // iOS يشترط إظهار كل إشعار يصل. غيره: من يستخدم التطبيق الآن يرى الجديد داخله.
  if (/iP(hone|ad|od)/.test(self.navigator.userAgent)) return event.waitUntil(show());
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((list) => (list.some((c) => c.focused && c.url.startsWith(self.registration.scope)) ? undefined : show())));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // المسار داخل التطبيق يأتي مع الإشعار؛ غير ذلك نفتح مركز الإشعارات.
  const to = event.notification.data && event.notification.data.to;
  const path = typeof to === 'string' && to.startsWith('/') ? to : '/notifications';
  const target = new URL('./#' + path, self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(target);
    await open.focus();
    return open.navigate(target).catch(() => {});
  }));
});
`;
