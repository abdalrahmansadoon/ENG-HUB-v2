/**
 * يحمّل بيانات العضو إلى ذاكرة الجهاز مسبقاً ليعمل التطبيق دون إنترنت.
 * Firestore يحفظ كل ما يقرؤه في الجهاز، وهذا يقرأ ما لم يفتحه العضو بعد.
 * القراءات تُحسب من حصة المشروع المجانية، فلا يتكرر قبل يوم، ولا يعمل مع توفير البيانات.
 */
import type { Store } from '../data/store';

const KEY = 'enghub.offline.sync';
/** أقل فاصل بين تحميلين، وكل أسبوع يُعاد التحميل كاملاً. */
export const EVERY = 24 * 3_600_000;
const MINE = ['tasks', 'progress', 'watch', 'sessions', 'goals', 'notes', 'decks', 'cards', 'settings'];

export interface Plan { path: string; options?: Parameters<Store['list']>[1] }

/** ما نحمّله: مثل استعلامات التطبيق نفسها، فالعضو لا يملك قراءة ما لا يراه. */
export function planFor(uid: string, readsAllTasks: boolean): Plan[] {
  return [
    { path: 'subjects' }, { path: 'profiles' }, { path: 'rooms' }, { path: 'announcements' }, { path: 'quizzes' },
    { path: 'items', options: { orderBy: ['createdAt', 'desc'], limit: 200 } },
    { path: 'tasks', options: readsAllTasks ? {} : { where: ['audience', 'array-contains-any', ['all', uid]] } },
    ...MINE.map((x) => ({ path: `users/${uid}/${x}` })),
  ];
}

export function lastSync(uid: string): number {
  try { return Number(JSON.parse(localStorage.getItem(KEY) ?? '{}')[uid]) || 0; } catch { return 0; }
}
const remember = (uid: string, at: number) => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) ?? '{}'), [uid]: at })); } catch { /* التخزين غير متاح */ }
};

export const due = (uid: string, now = Date.now()) => now - lastSync(uid) >= EVERY;
const saving = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** يحمّل خطة واحدة، ويعيد كم مجموعة نجحت. الفاشل (لا صلاحية، لا اتصال) يُتجاوز. */
export async function prefetch(store: Store, uid: string, readsAllTasks: boolean, force = false): Promise<number> {
  if (!navigator.onLine || (!force && (saving() || !due(uid)))) return 0;
  let ok = 0;
  for (const plan of planFor(uid, readsAllTasks)) {
    try { await store.list(plan.path, plan.options); ok++; } catch (error) { console.warn('offline', plan.path, (error as Error).message); }
  }
  // آخر رسائل كل غرفة.
  try {
    for (const room of await store.list('rooms')) {
      try { await store.list(`rooms/${room.id}/messages`, { orderBy: ['createdAt', 'desc'], limit: 20 }); ok++; } catch { /* لا صلاحية */ }
    }
  } catch { /* لا صلاحية */ }
  if (ok) remember(uid, Date.now());
  return ok;
}

/** يطلب من المتصفح ألا يمسح بيانات الموقع عند ضيق المساحة. */
export async function keepStorage() {
  try { return (await navigator.storage?.persist?.()) ?? false; } catch { return false; }
}
