import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import type { ChatState } from '../../data/types';

export type ChatPrefs = Omit<ChatState, 'id'>;
const fresh = (): ChatPrefs => ({ since: Date.now(), read: {}, muted: [], pinned: [], archived: [] });
const complete = (s: Partial<ChatPrefs>): ChatPrefs => ({ ...fresh(), ...s });

/**
 * علامات القراءة والكتم والتثبيت والأرشفة. تُزامن بين الأجهزة مع القواعد الجديدة،
 * وتبقى في المتصفح تحت القواعد الأقدم. null حتى تُعرف.
 */
export function useChatState() {
  const store = useStore();
  const { user, rules7, rules7Old } = useSession();
  const path = `users/${user.uid}/settings/chat`;
  const key = `enghub.chat.v1:${user.uid}`;
  const remote = useDoc<ChatState>(rules7 ? path : null);
  const [local, setLocal] = useState<ChatPrefs>(() => {
    try { const saved = localStorage.getItem(key); if (saved) return complete(JSON.parse(saved) as Partial<ChatPrefs>); } catch { /* التخزين غير متاح */ }
    return fresh();
  });
  useEffect(() => {
    if (!rules7Old) return;
    try { localStorage.setItem(key, JSON.stringify(local)); } catch { /* التخزين غير متاح */ }
  }, [local, key, rules7Old]);
  // أول استخدام: ما قبل الآن يعد مقروءاً.
  const created = useRef(false);
  useEffect(() => {
    if (!rules7 || remote.loading || remote.error || remote.data || created.current) return;
    created.current = true;
    store.set(path, { ...local }).catch(console.error);
  }, [rules7, remote.loading, remote.error, remote.data, store, path, local]);

  const state = useMemo(() => (rules7 ? (remote.data ? complete(remote.data) : null) : rules7Old ? local : null), [rules7, rules7Old, remote.data, local]);
  const patch = useCallback((change: Partial<ChatPrefs>) => {
    if (rules7) store.setMany([[path, change]], { merge: true }).catch(console.error);
    else setLocal((s) => ({ ...s, ...change, read: { ...s.read, ...change.read } }));
  }, [rules7, store, path]);
  return { state, patch };
}
