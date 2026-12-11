import { ArrowLeft, ArrowRight, Clock } from '../../ui/brandIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSession, useStore } from '../../data/context';
import { NOW, type Data } from '../../data/store';
import type { Answer, Attempt, Question, Quiz } from '../../data/types';
import { errorKey } from '../../lib/i18n';
import { countdown, deadlineOf, fitAnswer, isAnswered, shuffledOrder } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { AnswerInput, noFiles, Prompt, type Files } from './QuestionView';

interface Work extends Files { answers: Answer[]; leaves: number }
interface Props {
  quiz: Quiz; questions: Question[]; path: string; n: number;
  /** المحاولة المؤقتة الجارية */
  attempt?: Attempt;
  /** وقت الخادم الحالي */
  now: number;
  onSaving(saving: boolean): void;
  onSent(): void;
  /** يسجل وقت الإرسال لتقدير فرق ساعة الجهاز */
  onWrite(): void;
  moveFocus: { current: boolean };
}

const read = (key: string): (Work & { synced?: boolean }) | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: object | null) => {
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* التخزين غير متاح */ }
};

const draftOf = (path: string) => `enghub.draft.quiz:${path}`;
export const clearDraft = (path: string) => write(draftOf(path), null);

/** حل الاختبار: سؤال في كل مرة، وحفظ تلقائي على الجهاز، وعلى الخادم للمحاولة المؤقتة. */
export default function Runner({ quiz, questions, path, n, attempt, now, onSaving, onSent, onWrite, moveFocus }: Props) {
  const store = useStore();
  const { user, name, rules5 } = useSession();
  const { t, lang } = usePrefs();
  const { run, toast } = useFeedback();
  const timed = Boolean(quiz.duration);
  const draftKey = draftOf(path);
  const [work, setWork] = useState<Work>(() => {
    const draft = read(draftKey);
    // مسودة الجهاز تسبق الخادم فقط إن لم تصل إليه.
    const from = draft && (!attempt || !draft.synced) ? draft : attempt;
    return {
      answers: questions.map((q, i) => fitAnswer(q, from?.answers?.[i])),
      urls: from?.urls ?? [], names: from?.names ?? [], slots: from?.slots ?? [],
      leaves: Math.max(draft?.leaves ?? 0, attempt?.leaves ?? 0),
    };
  });
  const [at, setAt] = useState(0);
  const [uploads, setUploads] = useState(0);
  /** pending: تغيير لم يؤكده الخادم بعد */
  const [sync, setSync] = useState<'saved' | 'pending'>('saved');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: 'nearest' });
  }, [moveFocus]);

  const order = useMemo(() => (quiz.shuffle ? shuffledOrder(questions.length, `${user.uid}:${quiz.id}:${n}`) : questions.map((_, i) => i)),
    [quiz.shuffle, quiz.id, questions, user.uid, n]);
  const done = order.map((i) => isAnswered(questions[i], work.answers[i], work.slots.includes(i)));
  const count = done.filter(Boolean).length;

  /* الحفظ */
  const version = useRef(0);
  const sent = useRef(false);
  const latest = useRef(work);
  latest.current = work;
  const fields = (w: Work): Data => ({ answers: w.answers, urls: w.urls, names: w.names, slots: w.slots, leaves: w.leaves });
  const push = () => {
    if (!timed || sent.current || !version.current) return;
    const mine = version.current;
    onWrite();
    store.update(path, { ...fields(latest.current), savedAt: NOW }).then(() => {
      if (mine !== version.current) return;
      setSync('saved'); write(draftKey, { ...latest.current, synced: true });
    }).catch((e) => { console.error(e); if (!sent.current) toast(errorKey(e), true); });
  };
  const save = useRef(push);
  save.current = push;
  const change = (next: (old: Work) => Work) => { version.current++; setSync('pending'); setWork(next); };
  useEffect(() => {
    if (!version.current || sent.current) return;
    write(draftKey, { ...work, synced: false });
    if (!timed) { setSync('saved'); return; }
    const id = setTimeout(() => save.current(), 1200);
    return () => clearTimeout(id);
  }, [work, draftKey, timed]);

  // مغادرة الصفحة أثناء اختبار مؤقت تُسجَّل، ونحفظ قبلها.
  useEffect(() => {
    if (!timed || !rules5) return;
    const hidden = () => {
      if (document.visibilityState !== 'hidden' || sent.current) return;
      change((old) => ({ ...old, leaves: old.leaves + 1 }));
      setTimeout(() => save.current());
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [timed, rules5]);

  /* التسليم */
  const send = async () => {
    setAsking(false);
    if (!navigator.onLine) { toast('needOnline', true); return; }
    sent.current = true; setBusy(true); onSaving(true);
    const w = latest.current;
    const files = w.urls.length ? { urls: w.urls, names: w.names, slots: w.slots } : {};
    onWrite();
    const ok = await run(() => (attempt
      ? store.update(path, { ...fields(w), savedAt: NOW, submittedAt: NOW })
      // الحقول الإضافية تُرسل عند الحاجة فقط، فتقبلها القواعد الأقدم أيضاً.
      : store.set(path, { answers: w.answers, name, submittedAt: NOW, ...files, ...(n > 1 ? { n } : {}) })),
    quiz.kind === 'pdf' ? 'sentForReview' : 'saved');
    if (ok) { write(draftKey, null); onSent(); } else sent.current = false;
    setBusy(false); onSaving(false);
  };

  // الساعة تتجدد كل ثانية، فلا نعرض أكثر من مدة الاختبار.
  const remaining = attempt ? Math.min(deadlineOf(quiz, attempt) - now, (quiz.duration ?? 0) * 60_000) : Infinity;
  const over = remaining <= 0;
  const tried = useRef(0);
  useEffect(() => {
    if (!over || sent.current || busy || uploads || Date.now() - tried.current < 10_000) return;
    tried.current = Date.now();
    void send();
  });
  const announce = remaining <= 60_000 ? (over ? t('timeUp') : t('oneMinute')) : remaining <= 300_000 ? t('fiveMinutes') : '';

  const ask = () => {
    if (quiz.kind === 'pdf' && !count) { toast('emptyPdfSolution', true); return; }
    setAsking(true);
  };
  const go = (to: number) => {
    setAt(to);
    requestAnimationFrame(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'nearest' }); });
  };
  const index = order[at];
  const question = questions[index];
  const single = questions.length === 1;
  const [Prev, Next] = lang === 'ar' ? [ArrowRight, ArrowLeft] : [ArrowLeft, ArrowRight];

  return (
    <section className={`runner ${single ? 'single' : ''}`} aria-label={quiz.title}>
      <p className="sr" aria-live="assertive">{announce}</p>
      {over && <p className="notice">{t('timeUp')}</p>}
      <div className="runner-body">
        {(!single || attempt) && <aside className="q-side">
          <div className="runner-bar">
            {!single && <div className="runner-progress">
              <span>{t('answeredCount')}: <bdi>{count}</bdi> {t('of')} <bdi>{questions.length}</bdi></span>
              <progress max={questions.length} value={count} aria-label={t('answeredCount')} />
            </div>}
            {attempt && <p className={`quiz-timer ${remaining <= 60_000 ? 'low' : ''}`}><Clock size={18} aria-hidden /><span className="sr">{t('timerLeft')}</span><bdi dir="ltr">{countdown(remaining)}</bdi></p>}
            {attempt && <p className="sync">{t(sync === 'saved' ? 'autosaved' : navigator.onLine ? 'savingNow' : 'savingDevice')}</p>}
          </div>
        {!single && <nav className="q-palette" aria-label={t('questionNav')}>
          {order.map((_, i) => <button key={i} type="button" className={done[i] ? 'done' : ''} aria-current={i === at ? 'step' : undefined}
            aria-label={`${t('question')} ${i + 1}: ${t(done[i] ? 'isAnsweredLabel' : 'notAnsweredLabel')}`} onClick={() => go(i)}>{i + 1}</button>)}
        </nav>}
        </aside>}
        <div className="group">
          <fieldset key={index} ref={box} tabIndex={-1} className="card question">
            <legend className="sr">{t('question')} {at + 1}</legend>
            <Prompt question={question} n={single ? undefined : at + 1} />
            <AnswerInput question={question} slot={index} disabled={over || busy} answer={work.answers[index]} files={work} allowFiles={rules5}
              onChange={(answer) => change((old) => ({ ...old, answers: old.answers.map((a, i) => (i === index ? answer : a)) }))}
              onFiles={(next) => change((old) => ({ ...old, ...next({ ...noFiles, urls: old.urls, names: old.names, slots: old.slots }) }))}
              onBusy={(b) => setUploads((u) => u + (b ? 1 : -1))} />
          </fieldset>
          <div className="runner-nav">
            {!single && <>
              <button type="button" className="btn" disabled={at === 0} onClick={() => go(at - 1)}><Prev size={18} aria-hidden />{t('prevQuestion')}</button>
              <button type="button" className="btn" disabled={at === questions.length - 1} onClick={() => go(at + 1)}>{t('nextQuestion')}<Next size={18} aria-hidden /></button>
            </>}
            <button type="button" className={`btn submit ${single || at === questions.length - 1 || count === questions.length ? 'primary' : 'tonal'}`}
              disabled={busy || uploads > 0} aria-busy={busy} onClick={ask}>{t(quiz.kind === 'pdf' ? 'sendForReview' : 'submit')}</button>
          </div>
        </div>
      </div>
      {asking && (
        <Dialog title={t('submitAsk')} onClose={() => setAsking(false)}>
          {count < questions.length && <p className="notice">{t('unansweredCount')}: <bdi>{questions.length - count}</bdi></p>}
          <p>{t('submitFinal')}</p>
          <div className="actions">
            <button type="button" className="btn primary" onClick={send}>{t('confirmSubmitBtn')}</button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>{t('keepSolving')}</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
