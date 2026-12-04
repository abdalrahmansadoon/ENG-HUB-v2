import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useSession, useStore } from '../../data/context';
import { NOW, type Doc } from '../../data/store';
import { areaOf, dayKeyOf, emptyCounts, mergeDay, type Counts } from '../../lib/usage';

const FLUSH_MS = 5 * 60_000;
const SEEN_MS = 10 * 60_000;

/** يتابع وقت استعمال العضو: يعدّ الثواني والصفحة ظاهرة، ويكتبها مجمّعة كل 5 دقائق (خطة Spark محدودة الكتابة). */
export function useUsage() {
  const store = useStore();
  const { user, rules9 } = useSession();
  const { pathname } = useLocation();
  const area = useRef(areaOf(pathname));
  area.current = areaOf(pathname);
  const email = user.email, googleEmail = user.googleEmail ?? '', providers = (user.providers ?? []).join(',');

  // الحساب: ينشأ أول مرة ثم يُحدَّث آخر ظهور كل 10 دقائق على الأكثر.
  useEffect(() => {
    if (!rules9 || !email) return;
    const path = `accounts/${user.uid}`;
    const info = { email: email.slice(0, 200), googleEmail: googleEmail.slice(0, 200), providers: providers ? providers.split(',') : [] };
    let stop = () => {};
    let done = false;
    stop = store.watchDoc(path, (doc) => {
      if (done) return;
      done = true; stop();
      const seen = typeof doc?.lastSeen === 'number' ? doc.lastSeen : 0;
      if (!doc) store.set(path, { ...info, firstSeen: NOW, lastSeen: NOW }).catch((e) => console.error('account', e));
      else if (Date.now() - seen > SEEN_MS) store.update(path, { ...info, lastSeen: NOW }).catch((e) => console.error('account', e));
    }, () => {});
    return () => { done = true; stop(); };
  }, [store, rules9, user.uid, email, googleEmail, providers]);

  // الثواني: عدّاد كل ثانية والصفحة ظاهرة.
  useEffect(() => {
    if (!rules9) return;
    const base = `accounts/${user.uid}/days`;
    let pending: Counts = emptyCounts();
    let opens = 1; // هذه الجلسة فتحت الموقع مرة
    let day = dayKeyOf(Date.now());
    let busy = false;
    const total = () => Object.values(pending).reduce((n, v) => n + v, 0);
    const flush = () => {
      if (busy || (!total() && !opens)) return;
      busy = true;
      const add = pending, o = opens, key = day;
      pending = emptyCounts(); opens = 0;
      // نقرأ ما كُتب فعلاً ثم نكتب مجموعاً مطلقاً لا ينقص أبداً.
      let stop = () => {}, got = false;
      const give = (doc: Doc | null) => {
        if (got) return;
        got = true; stop();
        store.set(`${base}/${key}`, { ...mergeDay(doc as never, add, o), at: NOW })
          .catch((e) => { console.error('usage', e); for (const k of Object.keys(add) as (keyof Counts)[]) pending[k] += add[k]; opens += o; })
          .finally(() => { busy = false; });
      };
      stop = store.watchDoc(`${base}/${key}`, give, () => { got = true; busy = false; pending = add; opens = o; });
    };
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const now = dayKeyOf(Date.now());
      if (now !== day) { flush(); day = now; }
      pending[area.current] += 1;
    }, 1000);
    const timer = setInterval(flush, FLUSH_MS);
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(tick); clearInterval(timer); document.removeEventListener('visibilitychange', hide); flush(); };
  }, [store, rules9, user.uid]);
}
