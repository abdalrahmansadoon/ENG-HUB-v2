import { useEffect } from 'react';
import { useSession, useStore } from '../../data/context';
import { clip, shouldReport } from '../../lib/errorlog';

/** يرسل أخطاء الواجهة التي تصيب العضو إلى المشرف (قواعد r13)، بسقف صغير لكل جلسة. */
export function useErrorLog() {
  const { user, name, rules13 } = useSession();
  const store = useStore();
  useEffect(() => {
    if (!rules13) return;
    const seen = new Set<string>();
    const send = (message: string, stack: string) => {
      if (!shouldReport(message, seen)) return;
      // الفشل هنا صامت: سجل الأخطاء لا يجوز أن يسبب خطأً جديداً
      void store.set(`errorLogs/${store.newId()}`, {
        uid: user.uid, name: clip(name, 80), message: clip(message, 300), stack: clip(stack, 1200),
        path: clip(location.hash || '/', 200), ua: clip(navigator.userAgent, 200), at: Date.now(),
      }).catch(() => undefined);
    };
    const onError = (e: ErrorEvent) => send(e.message, e.error?.stack ?? `${e.filename}:${e.lineno}`);
    const onRejection = (e: PromiseRejectionEvent) => send(e.reason?.message ?? String(e.reason), e.reason?.stack ?? '');
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => { window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onRejection); };
  }, [rules13, store, user.uid, name]);
}
