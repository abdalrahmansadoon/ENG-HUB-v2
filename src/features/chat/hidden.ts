import { useMemo, useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';

/** الرسائل التي أخفاها العضو عن نفسه («حذف عندي»). تُحفظ في الجهاز دائماً، وفي حسابه أيضاً مع القواعد 10 فتتبعه إلى أجهزته. */
export const hiddenKey = (convKey: string, id: string) => `${convKey}:${id}`.slice(0, 160);
const LIMIT = 400;

export function useHidden() {
  const store = useStore();
  const { user, rules10 } = useSession();
  const path = `users/${user.uid}/settings/hidden`;
  const doc = useDoc<{ id: string; keys?: string[] }>(rules10 ? path : null);
  const slot = `enghub.hidden:${user.uid}`;
  const [local, setLocal] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(slot) || '[]'); } catch { return []; } });
  const set = useMemo(() => new Set([...local, ...(doc.data?.keys ?? [])]), [local, doc.data]);
  const hide = async (keys: string[]) => {
    const mine = [...new Set([...local, ...keys])].slice(-LIMIT);
    setLocal(mine);
    try { localStorage.setItem(slot, JSON.stringify(mine)); } catch { /* التخزين غير متاح */ }
    if (rules10) await store.set(path, { keys: [...new Set([...(doc.data?.keys ?? []), ...keys])].slice(-LIMIT) });
  };
  return { hidden: set, hide };
}
