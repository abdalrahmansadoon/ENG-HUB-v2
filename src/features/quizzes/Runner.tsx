import { ArrowLeft, ArrowRight, NIcon } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession, useStore } from '../../data/context';
import { NOW, type Data } from '../../data/store';
import type { Answer, Attempt, Question, Quiz } from '../../data/types';
import { errorKey } from '../../lib/i18n';
import { countdown, deadlineOf, fitAnswer, isAnswered, shuffledOrder } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { Dialog, PageHead } from '../../ui/kit';
import { useSubjects } from '../useSubjects';
import { usePrefs } from '../../ui/prefs';
import { AnswerInput, noFiles, Prompt, typeKeys, type Files } from './QuestionView';
import { typeOf, marksOf } from '../../lib/quiz';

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
  /** محتوى يسبق السؤال (ملف PDF) */
  top?: ReactNode;
}

const read = (key: string): (Work & { synced?: boolean }) | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: object | null) => {
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* التخزين غير متاح */ }
};

const draftOf = (path: string) => `enghub.draft.quiz:${path}`;
export const clearDraft = (path: string) => write(draftOf(path), null);

/** حل الاختبار: سؤال في كل مرة، وحفظ تلقائي على الجهاز، وعلى الخادم للمحاولة المؤقتة. */
export default function Runner({ quiz, questions, path, n, attempt, now, onSaving, onSent, onWrite, moveFocus, top }: Props) {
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
  // علامات «للمراجعة»: على الجهاز فقط، لا تدخل في التسليم
  const flagKey = `${draftKey}:flags`;
  const [flags, setFlags] = useState<number[]>(() => { try { const v = JSON.parse(localStorage.getItem(flagKey) ?? '[]'); return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []; } catch { return []; } });
  const flip = (i: number) => setFlags((old) => { const next = old.includes(i) ? old.filter((n) => n !== i) : [...old, i]; write(flagKey, next.length ? next as unknown as object : null); return next; });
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

  const last = at === questions.length - 1;
  const marks = marksOf(question);
  const subjects = useSubjects();
  const submitBtn = (cls: string) => (
    <button type="button" className={`btn ${cls}`} disabled={busy || uploads > 0} aria-busy={busy} onClick={ask}><NIcon name="check" size={18} aria-hidden />{t(single ? (quiz.kind === 'pdf' ? 'sendForReview' : 'submit') : 'dRqFinish')}</button>
  );
  return (
    <div className="g2-page g2-run">
      <PageHead title={quiz.title} sub={subjects.nameOf(quiz.subjectId)} crumb={[t('quizzes'), t('g2RunCrumb')]}>
        <Link to="/quizzes" className="btn"><NIcon name="download" size={18} aria-hidden />{t('dRqSaveExit')}</Link>
      </PageHead>
      <p className="sr" aria-live="assertive">{announce}</p>
      {over && <p className="notice">{t('timeUp')}</p>}
      {top}
      <section className={`g2-cols${single ? ' is-single' : ''}`} aria-label={quiz.title}>
        <div className="card g2-qcardrun">
          <fieldset key={index} ref={box} tabIndex={-1} className="g2-fs">
            <legend className="sr">{t('question')} {at + 1}</legend>
            {!single && <>
              <div className="card-head g2-qhead">
                <h2><NIcon name="file-text" size={20} className="ico" aria-hidden />{t('question')} <bdi>{at + 1}</bdi> {t('of')} <bdi>{questions.length}</bdi></h2>
                <span className="tag blue">{t(typeKeys[typeOf(question)])}{marks > 1 && <> · <bdi>{marks}</bdi> {t('marksUnit')}</>}</span>
              </div>
              <div className="progress g2-prog" role="progressbar" aria-label={t('dRqProgress')} aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={at + 1}><i style={{ inlineSize: `${((at + 1) / questions.length) * 100}%` }} /></div>
            </>}
            <Prompt question={question} n={undefined} />
            <div className="g2-answers">
              <AnswerInput question={question} slot={index} disabled={over || busy} answer={work.answers[index]} files={work} allowFiles={rules5}
                onChange={(answer) => change((old) => ({ ...old, answers: old.answers.map((a, i) => (i === index ? answer : a)) }))}
                onFiles={(next) => change((old) => ({ ...old, ...next({ ...noFiles, urls: old.urls, names: old.names, slots: old.slots }) }))}
                onBusy={(b) => setUploads((u) => u + (b ? 1 : -1))} />
            </div>
          </fieldset>
          <div className="g2-nav">
            {!single && <>
              <button type="button" className="btn g2-prev" disabled={at === 0} onClick={() => go(at - 1)}><Prev size={18} aria-hidden />{t('dRqPrev')}</button>
              <button type="button" className={`text-btn g2-flag${flags.includes(index) ? ' is-on' : ''}`} aria-pressed={flags.includes(index)} onClick={() => flip(index)}><NIcon name="pin" size={16} aria-hidden />{t(flags.includes(index) ? 'dRqUnflag' : 'dRqFlag')}</button>
              <button type="button" className="btn primary g2-next" disabled={last} onClick={() => go(at + 1)}>{t('dRqNext')}<Next size={18} aria-hidden /></button>
            </>}
            {single && submitBtn('primary g2-next')}
          </div>
        </div>
        {(!single || attempt) && <aside className="card g2-side">
          {attempt && <>
            <div className="card-head"><h2><NIcon name="clock" size={20} className="ico" aria-hidden />{t('dRqTimeLeft')}</h2></div>
            <p className={`g2-clock${remaining <= 60_000 ? ' is-low' : ''}`}><span className="sr">{t('timerLeft')}</span><bdi dir="ltr">{countdown(remaining)}</bdi></p>
          </>}
          {!single && <>
            <div className="card-head g2-maphead"><h2><NIcon name="grid" size={20} className="ico" aria-hidden />{t('g2QMap')}</h2></div>
            <nav className="g2-map" aria-label={t('questionNav')}>
              {order.map((_, i) => <button key={i} type="button" className={`${done[i] ? 'is-done' : ''} ${flags.includes(i) ? 'is-flag' : ''}`} aria-current={i === at ? 'step' : undefined}
                aria-label={`${t('question')} ${i + 1}: ${t(done[i] ? 'isAnsweredLabel' : 'notAnsweredLabel')}${flags.includes(i) ? ` · ${t('dRqLegendFlag')}` : ''}`} onClick={() => go(i)}><bdi>{i + 1}</bdi></button>)}
            </nav>
            <p className="g2-count">{t('dRqAnswered')} <bdi>{count}</bdi> {t('of')} <bdi>{questions.length}</bdi></p>
          </>}
          <p className="g2-sync">{t(sync === 'saved' ? 'autosaved' : navigator.onLine ? 'savingNow' : 'savingDevice')}</p>
          {!single && submitBtn('g2-finish')}
        </aside>}
      </section>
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
    </div>
  );
}
