import { useCallback, useState } from 'react';
import { useSession } from '../../data/context';

/** تثبيت الملاحظات محفوظ على هذا الجهاز: قواعد الملاحظات لا تقبل حقلاً جديداً، ولا تُعدَّل القواعد من الواجهة. */
const key = (uid: string) => `enghub.notes.pinned.${uid}`;
const read = (uid: string): string[] => { try { const v = JSON.parse(localStorage.getItem(key(uid)) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };

export function usePins() {
  const { user } = useSession();
  const [ids, setIds] = useState(() => read(user.uid));
  const toggle = useCallback((id: string, on?: boolean) => {
    const cur = read(user.uid);
    const has = cur.includes(id);
    const want = on ?? !has;
    if (want === has) return;
    const next = want ? [...cur, id] : cur.filter((x) => x !== id);
    try { localStorage.setItem(key(user.uid), JSON.stringify(next)); } catch { /* التخزين غير متاح */ }
    setIds(next);
  }, [user.uid]);
  return { pinned: ids, isPinned: (id: string) => ids.includes(id), toggle };
}
