import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { errorKey, type Key } from '../lib/i18n';
import { Dialog } from './kit';
import { usePrefs } from './prefs';

interface Feedback {
  toast(key: Key, bad?: boolean): void;
  confirm(key: Key): Promise<boolean>;
  /** ينفذ عملية ويعرض خطأها. يعيد false عند الفشل. */
  run(task: () => Promise<unknown>, success?: Key): Promise<boolean>;
}
const Context = createContext<Feedback | null>(null);
export const useFeedback = () => useContext(Context)!;

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  const [note, setNote] = useState<{ key: Key; bad: boolean; n: number } | null>(null);
  const [question, setQuestion] = useState<Key | null>(null);
  const answer = useRef<(v: boolean) => void>(() => {});
  // النافذة المنبثقة تغطي كل ما خارجها، فنعرض التنبيه داخلها إن كانت مفتوحة.
  const [host, setHost] = useState<Element>(document.body);
  // وإذا أُغلقت النافذة بعد ظهور التنبيه (كما بعد الحفظ) ننقله خارجها كي لا يختفي معها.
  useLayoutEffect(() => {
    if (!note) return;
    const pick = () => setHost([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body);
    pick();
    const watch = new MutationObserver(pick);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [note]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), note.bad ? 6000 : 3000);
    return () => clearTimeout(id);
  }, [note]);

  const toast = useCallback((key: Key, bad = false) => setNote({ key, bad, n: Date.now() }), []);
  // كتابة عُدّت محفوظة (دون اتصال) ثم رفضها الخادم: لا نتركها صامتة.
  useEffect(() => {
    const rejected = (e: Event) => { console.error((e as CustomEvent).detail); toast(errorKey((e as CustomEvent).detail), true); };
    addEventListener('enghub:write-rejected', rejected);
    return () => removeEventListener('enghub:write-rejected', rejected);
  }, [toast]);
  const confirm = useCallback((key: Key) => new Promise<boolean>((resolve) => { answer.current = resolve; setQuestion(key); }), []);
  const run = useCallback(async (task: () => Promise<unknown>, success?: Key) => {
    const fail = (e: unknown) => { console.error(e); toast(errorKey(e), true); };
    try {
      const pending = task();
      // دون اتصال لا يرد الخادم: العملية محفوظة محلياً وستُرسل لاحقاً.
      if (!navigator.onLine) { pending.catch(fail); toast('offline'); return true; }
      await pending;
      if (success) toast(success);
      return true;
    } catch (e) { fail(e); return false; }
  }, [toast]);

  const close = (v: boolean) => { setQuestion(null); answer.current(v); };
  return (
    <Context.Provider value={{ toast, confirm, run }}>
      {children}
      {createPortal(<div className="toast-zone" role="status">{note && <p key={note.n} className={note.bad ? 'toast bad' : 'toast'}>{t(note.key)}</p>}</div>, host)}
      {question && (
        <Dialog title={t('confirm')} onClose={() => close(false)}>
          <p>{t(question)}</p>
          <div className="actions">
            <button className="btn danger" onClick={() => close(true)}>{t('confirm')}</button>
            <button className="btn" onClick={() => close(false)}>{t('cancel')}</button>
          </div>
        </Dialog>
      )}
    </Context.Provider>
  );
}
