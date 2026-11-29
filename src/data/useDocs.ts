import { useEffect, useRef, useState } from 'react';
import { useStore } from './context';
import type { Doc } from './store';

/**
 * يتابع عدة مستندات يتغير عددها. undefined لم يصل بعد، وnull غير موجود أو مرفوض.
 * المستند الذي بقي مطلوباً لا يعاد الاشتراك فيه.
 */
export function useDocs(paths: string[]): Record<string, Doc | null | undefined> {
  const store = useStore();
  const [docs, setDocs] = useState<Record<string, Doc | null>>({});
  const live = useRef(new Map<string, () => void>());
  const key = paths.join('\n');
  useEffect(() => {
    const wanted = new Set(key ? key.split('\n') : []);
    for (const [path, stop] of live.current) {
      if (wanted.has(path)) continue;
      stop(); live.current.delete(path);
      setDocs((old) => { const next = { ...old }; delete next[path]; return next; });
    }
    for (const path of wanted) {
      if (live.current.has(path)) continue;
      const put = (doc: Doc | null) => setDocs((old) => ({ ...old, [path]: doc }));
      live.current.set(path, store.watchDoc(path, put, (e) => { console.error(path, e); put(null); }));
    }
  }, [key, store]);
  useEffect(() => {
    const all = live.current;
    return () => { for (const stop of all.values()) stop(); all.clear(); };
  }, [store]);
  return docs;
}
