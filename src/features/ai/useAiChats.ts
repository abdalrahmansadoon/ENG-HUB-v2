import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCollection, useSession, useStore } from '../../data/context';
import { cleanChats, MAX_CHATS, readLocal, trimChat, writeLocal, type AiChat } from '../../lib/aiChats';

/**
 * سجل محادثات الطالب. مع القواعد 16 يُحفظ في حسابه (يتبعه بين الأجهزة)، وقبلها على هذا الجهاز فقط.
 * المحادثة مستند واحد، فتُسلَّم كاملة لأي نموذج يُختار بعدها.
 */
export function useAiChats() {
  const { user, rules16 } = useSession();
  const store = useStore();
  const path = `users/${user.uid}/aiChats`;
  const cloud = useCollection<AiChat>(rules16 ? path : null, { orderBy: ['updatedAt', 'desc'], limit: MAX_CHATS });
  const [local, setLocal] = useState<AiChat[]>(() => readLocal(user.uid));
  useEffect(() => { setLocal(readLocal(user.uid)); }, [user.uid]);
  const chats = useMemo(() => (rules16 ? cleanChats(cloud.data) : local), [rules16, cloud.data, local]);

  const save = useCallback(async (chat: AiChat) => {
    const next = trimChat(chat);
    if (!next.messages.length) return;
    if (rules16) {
      const { id, ...data } = next;
      await store.set(`${path}/${id}`, data);
      // الأقدم يُحذف حتى لا يتضخم السجل.
      const extra = chats.filter((c) => c.id !== id).slice(MAX_CHATS - 1);
      for (const c of extra) await store.remove(`${path}/${c.id}`).catch(() => {});
    } else {
      setLocal((all) => { const rest = all.filter((c) => c.id !== next.id); const merged = [next, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS); writeLocal(user.uid, merged); return merged; });
    }
  }, [rules16, store, path, chats, user.uid]);

  const remove = useCallback(async (id: string) => {
    if (rules16) await store.remove(`${path}/${id}`);
    else setLocal((all) => { const merged = all.filter((c) => c.id !== id); writeLocal(user.uid, merged); return merged; });
  }, [rules16, store, path, user.uid]);

  return { chats, loading: rules16 ? cloud.loading : false, error: rules16 ? cloud.error : null, cloud: rules16, save, remove };
}
export type ChatStore = ReturnType<typeof useAiChats>;
