import { Clock } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { AnswerKey, Quiz, QuizPaper } from '../../data/types';
import { allowed, attemptId, deadlineOf, GRACE, isFinished, keyOpen, totalOf, windowState } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import PdfPanel from './PdfPanel';
import Review, { stamp } from './Review';
import Runner, { clearDraft } from './Runner';
import { useMyAttempts, useNow } from './useAttempts';

/** اختبار يحتاج القواعد الأحدث ليعمل. */
export const needsRules5 = (quiz: Quiz) => Boolean(quiz.guarded || quiz.duration || quiz.opensAt || quiz.closesAt || (quiz.attempts ?? 1) > 1 || (quiz.reveal ?? 'submit') !== 'submit');

/** فرق ساعة الخادم عن ساعة الجهاز، يُقدَّر من أوقات الحفظ المؤكدة. */
function useSkew(savedAt: number | undefined) {
  const sent = useRef(0);
  const [skew, setSkew] = useState(() => { try { return Number(localStorage.getItem('enghub.skew')) || 0; } catch { return 0; } });
  useEffect(() => {
    if (!savedAt || !sent.current || Date.now() - sent.current > 15_000) return;
    const gap = savedAt - sent.current;
    const next = Math.abs(gap) > 5000 ? gap : 0;
    setSkew(next);
    try { localStorage.setItem('enghub.skew', String(next)); } catch { /* التخزين غير متاح */ }
  }, [savedAt]);
  return { skew, mark: () => { sent.current = navigator.onLine ? Date.now() : 0; } };
}

/** عنوان صفحة الاختبار للطالب: يتبدل بين الحل والنتيجة. */
export interface Head { title?: string; sub?: string; exit?: boolean }

export default function StudentView({ quiz, onHead }: { quiz: Quiz; onHead(h: Head | null): void }) {
  const { rules5, rules5Old } = useSession();
  const { t } = usePrefs();
  if (needsRules5(quiz) && !rules5) return rules5Old ? <p className="notice">{t('rules5Student')}</p> : <Status loading />;
  return <Solve quiz={quiz} onHead={onHead} />;
}

function Solve({ quiz, onHead }: { quiz: Quiz; onHead(h: Head | null): void }) {
  const store = useStore();
  const { user, name, rules5 } = useSession();
  const { t, lang } = usePrefs();
  const { run, toast } = useFeedback();
  const base = `quizzes/${quiz.id}`;
  const attempts = useMyAttempts([quiz])[quiz.id];
  const [saving, setSaving] = useState(false);
  const [again, setAgain] = useState(false);
  // بعد البدء أو التسليم ينتقل التركيز إلى ما ظهر، فلا يضيع على مستخدم لوحة المفاتيح.
  const moveFocus = useRef(false);
  const clock = useNow();
  const timed = Boolean(quiz.duration);
  const open = attempts?.find((a) => !a.submittedAt);
  const { skew, mark } = useSkew(open?.savedAt);
  const now = clock + skew;
  const active = timed && open?.startedAt && now < deadlineOf(quiz, open) + GRACE - 10_000 ? open : undefined;
  const state = windowState(quiz, now);

  // الأسئلة المحمية تُطلب بعد أن يسمح الخادم بها: بعد الفتح، وبعد تأكيد بدء المؤقت.
  const canPaper = quiz.guarded && (!quiz.opensAt || now > quiz.opensAt + 3000) && (!timed || Boolean(attempts?.length && !saving));
  const [paperAsked, setPaperAsked] = useState(false);
  useEffect(() => { if (canPaper) setPaperAsked(true); }, [canPaper]);
  const paper = useDoc<QuizPaper>(paperAsked ? `${base}/private/paper` : null);
  // ولا نطلب مفتاح الإجابة إلا بعد أن يؤكد الخادم المحاولة.
  const key = useDoc<AnswerKey>(quiz.kind === 'mcq' && !saving && keyOpen(quiz, attempts?.[0], now) ? `${base}/private/key` : null);

  if (!attempts) return <Status loading />;
  const pdf = quiz.kind === 'pdf';
  const pdfUrl = quiz.guarded ? paper.data?.pdfUrl ?? '' : quiz.pdfUrl;
  const stored = quiz.guarded ? paper.data?.questions : quiz.questions;
  // اختبار PDF سؤال واحد: رفع الحل.
  const questions = pdf ? (quiz.guarded && !paper.data ? undefined : [{ type: 'file' as const, text: t('yourSolution'), imageUrl: '', options: [], marks: totalOf(quiz, []) || 10 }]) : stored;
  const total = allowed(quiz);
  const canNew = state === 'open' && attempts.length < (rules5 ? total : 1);
  const count = quiz.count ?? (pdf ? 1 : quiz.questions.length);

  // اختبار PDF دون القواعد الأحدث: فتح الملف فقط.
  if (pdf && !rules5) return <PdfPanel url={pdfUrl} />;

  const waitPaper = quiz.guarded ? <Status loading={!paper.error} error={paper.error} /> : <Status loading />;
  const runner = (n: number, attempt?: typeof open) => (
    <>
      {pdf && <PdfPanel url={pdfUrl} />}
      {questions?.length ? <Runner key={n} quiz={quiz} questions={questions} n={n} attempt={attempt} now={now}
        path={`${base}/attempts/${attemptId(user.uid, n)}`} moveFocus={moveFocus} onHead={onHead} onWrite={mark} onSaving={setSaving} onSent={() => { moveFocus.current = true; setAgain(false); }} /> : waitPaper}
    </>
  );

  if (active) return saving && !paper.data && quiz.guarded ? <Status loading /> : runner(active.n ?? 1, active);

  const start = async () => {
    if (!navigator.onLine) { toast('needOnline', true); return; }
    const n = attempts.length + 1;
    // مسودة قديمة على الجهاز لا تخص المحاولة الجديدة.
    clearDraft(`${base}/attempts/${attemptId(user.uid, n)}`);
    setSaving(true); mark(); moveFocus.current = true;
    await run(() => store.set(`${base}/attempts/${attemptId(user.uid, n)}`, {
      answers: Array<number>(count).fill(-1), name, startedAt: NOW, savedAt: NOW, leaves: 0, ...(n > 1 ? { n } : {}),
    }));
    setSaving(false); setAgain(false);
  };
  const intro = (
    <section className="card pad group start-card">
      <dl className="facts">
        {!pdf && <div><dt>{t('questions')}</dt><dd><bdi>{count}</bdi></dd></div>}
        {timed && <div><dt>{t('durationMin')}</dt><dd><bdi>{quiz.duration}</bdi></dd></div>}
        {total > 1 && <div><dt>{t('attemptsLeft')}</dt><dd><bdi>{total - attempts.length}</bdi></dd></div>}
      </dl>
      <p>{t('timerNote')}</p>
      <p className="muted">{t('leavesNote')}</p>
      <button type="button" className="btn primary" onClick={start} disabled={saving} aria-busy={saving}><Clock size={18} aria-hidden />{t('startQuiz')}</button>
    </section>
  );

  if (saving) return <Status loading />;
  // المحاولة غير المؤقتة تبدأ مباشرة، والمؤقتة بزر.
  if (canNew && (again || !attempts.length)) return timed ? intro : <>{total === 1 && <p className="muted">{t('oneAttempt')}</p>}{runner(attempts.length + 1)}</>;
  if (!attempts.length) {
    return <Empty title={t(state === 'soon' ? 'notOpenYet' : 'quizClosed')}>{state === 'soon' && <p>{t('opensOn')} {stamp(quiz.opensAt!, lang)}</p>}</Empty>;
  }
  const finished = attempts.filter((a) => isFinished(quiz, a, now) || (timed && !a.submittedAt));
  if (!finished.length) return <Status loading />;
  if (quiz.guarded && !paper.data && !paper.error) return <Status loading />;
  return (
    <>
      {pdf && <PdfPanel url={pdfUrl} />}
      {key.loading ? <Status loading /> : <Review quiz={quiz} questions={questions ?? []} attempts={finished} answerKey={key.data} moveFocus={moveFocus} onHead={onHead}
        onNew={canNew ? () => { moveFocus.current = true; setAgain(true); } : undefined} left={total - attempts.length} />}
    </>
  );
}
