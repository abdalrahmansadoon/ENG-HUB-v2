import { useCallback } from 'react';
import { useSession, useStore } from './context';
import { NOW } from './store';
import type { LogAction } from './types';

/** يسجل إجراءً إدارياً. فشل التسجيل لا يعطل الإجراء نفسه. */
export function useLog() {
  const store = useStore();
  const { user, name, isAdmin, staff, rules6 } = useSession();
  const allowed = rules6 && (isAdmin || Boolean(staff));
  return useCallback((action: LogAction, label = '') => {
    if (!allowed) return;
    store.add('log', { by: user.uid, name, action, label: label.slice(0, 200), at: NOW }).catch((e) => console.error('log', e));
  }, [allowed, store, user.uid, name]);
}
