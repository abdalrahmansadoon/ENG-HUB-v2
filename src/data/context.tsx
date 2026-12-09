import { createContext, useContext, useEffect, useState } from 'react';
import type { AuthUser, Backend, QueryOptions } from './store';
import type { Perm, Staff } from './types';

export const BackendContext = createContext<Backend | null>(null);
export const useBackend = () => useContext(BackendContext)!;
export const useStore = () => useBackend().store;

export interface Session {
  user: AuthUser; name: string; photoURL: string; isAdmin: boolean;
  /** قواعد قاعدة البيانات المنشورة تدعم المزايا الجديدة */
  rules2: boolean;
  /** تأكد أن القواعد المنشورة قديمة */
  rulesOld: boolean;
  /** القواعد تدعم المذاكرة والملاحظات والبطاقات والإعلانات */
  rules3: boolean;
  rules3Old: boolean;
  /** القواعد تدعم مزامنة المشاهدة والبلاغات */
  rules4: boolean;
  rules4Old: boolean;
  /** القواعد تدعم الاختبارات المؤقتة والمحاولات وملفات الحل والتصحيح */
  rules5: boolean;
  rules5Old: boolean;
  /** القواعد تدعم الأدوار وطلبات الانضمام وسجل النشاط */
  rules6: boolean;
  rules6Old: boolean;
  /** القواعد تدعم المحادثات الخاصة والمجموعات وتفاعلات الرسائل */
  rules7: boolean;
  rules7Old: boolean;
  /** القواعد تدعم خصوصية الملف الشخصي (profileInfo) */
  rules8: boolean;
  rules8Old: boolean;
  /** القواعد تدعم حساب العضو ونشاطه (accounts) */
  rules9: boolean;
  rules9Old: boolean;
  rules10: boolean;
  rules10Old: boolean;
  rules11: boolean;
  rules11Old: boolean;
  rules12: boolean;
  rules12Old: boolean;
  rules13: boolean;
  rules13Old: boolean;
  rules14: boolean;
  rules14Old: boolean;
  rules15: boolean;
  rules15Old: boolean;
  rules16: boolean;
  rules16Old: boolean;
  rules17: boolean;
  rules17Old: boolean;
  /** صلاحيات المشرف المساعد، إن وُجدت */
  staff: Staff | null;
  /** هل يحق له هذا الإجراء؟ المشرف الكامل يحق له كل شيء. subjectId يحصره في مادة ('' = عام). */
  can(perm: Perm, subjectId?: string): boolean;
}
export const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext)!;

interface Result<T> { data: T; loading: boolean; error: Error | null }

function useLive<T>(key: string | null, empty: T, subscribe: (next: (v: T) => void, fail: (e: Error) => void) => () => void, retry = 0): Result<T> {
  const [state, setState] = useState<Result<T> & { key: string | null }>({ key: null, data: empty, loading: true, error: null });
  useEffect(() => {
    if (key === null) return;
    let tries = 0;
    let timer = 0;
    let stop = () => {};
    const start = () => {
      stop = subscribe(
        (data) => { tries = 0; setState({ key, data, loading: false, error: null }); },
        (error) => {
          const refused = (error as { code?: string }).code === 'permission-denied';
          // الرفض ينهي الاشتراك، فنعيده بعد مهلة تتضاعف.
          if (refused && tries < retry) { timer = window.setTimeout(() => { stop(); start(); }, 800 * 2 ** tries++); return; }
          console.error(key, error); setState({ key, data: empty, loading: false, error });
        },
      );
    };
    start();
    return () => { clearTimeout(timer); stop(); };
    // المفتاح يمثل المسار والاستعلام كاملين.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  // لا نعرض أبداً بيانات مسار سابق.
  if (key === null) return { data: empty, loading: false, error: null };
  if (state.key !== key) return { data: empty, loading: true, error: null };
  return state;
}

const none: never[] = [];
export function useCollection<T extends { id: string }>(path: string | null, options: QueryOptions = {}) {
  const store = useStore();
  const key = path && `${path}?${JSON.stringify(options)}`;
  return useLive<T[]>(key, none, (next, fail) => store.watch(path!, options, (d) => next(d as unknown as T[]), fail), options.retry);
}
export function useDoc<T extends { id: string }>(path: string | null) {
  const store = useStore();
  return useLive<T | null>(path, null, (next, fail) => store.watchDoc(path!, (d) => next(d as unknown as T | null), fail));
}
