import { useCallback } from 'react';
import { useSession, useStore } from '../../data/context';
import { NOW, type Data } from '../../data/store';

export interface Outgoing {
  text: string; imageUrl?: string; replyTo?: string; replyId?: string;
  fileUrl?: string; fileName?: string; ref?: string; refTitle?: string; forwarded?: boolean;
}

/** يضيف رسالة باسم العضو. الحقول الفارغة لا تُرسل، فتقبلها القواعد الأقدم. */
export function useSend() {
  const store = useStore();
  const { user, name } = useSession();
  return useCallback((path: string, { text, imageUrl = '', replyTo = '', ...rest }: Outgoing) => {
    const extra: Data = Object.fromEntries(Object.entries(rest).filter(([, v]) => v));
    return store.add(`${path}/messages`, { uid: user.uid, name, text, imageUrl, replyTo, createdAt: NOW, ...extra });
  }, [store, user.uid, name]);
}
