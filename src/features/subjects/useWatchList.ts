import { useMemo } from 'react';
import { useCollection, useSession } from '../../data/context';
import type { Watch } from '../../data/types';
import { mergeWatch } from '../../lib/watch';

/** سجلات المشاهدة لمادة: من هذا المتصفح، ومن قاعدة البيانات إن كانت تدعمها. */
export function useWatchList(subjectId: string, itemIds: string[]) {
  const { user, rules4 } = useSession();
  const remote = useCollection<Watch>(rules4 ? `users/${user.uid}/watch` : null, { where: ['subjectId', '==', subjectId] });
  const ids = itemIds.join(',');
  return useMemo(() => {
    const all: Record<string, Watch> = {};
    for (const id of ids ? ids.split(',') : []) {
      try {
        const local = JSON.parse(localStorage.getItem(`enghub.watch.v1:${user.uid}:${id}`) ?? 'null') as Watch | null;
        if (local?.parts) all[id] = local;
      } catch { /* التخزين غير متاح */ }
    }
    for (const w of remote.data) all[w.id] = all[w.id] ? mergeWatch(w, all[w.id]) : w;
    return all;
  }, [ids, remote.data, user.uid]);
}
