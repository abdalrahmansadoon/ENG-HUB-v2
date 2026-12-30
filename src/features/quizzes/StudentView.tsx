import { ArrowLeft, ArrowRight, NIcon } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { AnswerKey, Quiz, QuizPaper } from '../../data/types';
import { allowed, attemptId, deadlineOf, GRACE, isFinished, keyOpen, totalOf, windowState } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { PageHead, Status } from '../../ui/kit';
import RichText from '../notes/RichText';
import { useCollection } from '../../data/context';
import type { Item } from '../../data/types';
import { useSubjects } from '../useSubjects';
import { quizTypeKey } from './tags';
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

export default function StudentView({ quiz }: { quiz: Quiz }) {
  const { rules5, rules5Old } = useSession();
  const { t } = usePrefs();
  if (needsRules5(quiz) && !rules5) return rules5Old ? <p className="notice">{t('rules5Student')}</p> : <Status loading />;
  return <Solve quiz={quiz} />;
}

function Solve({ quiz }: { quiz: Quiz }) {
  const store = useStore();
  const { user, name, rules5 } = useSession();
  const { t } = usePrefs();
  const { run, toast } = useFeedback();
  const base = `quizzes/${quiz.id}`;
  const attempts = useMyAttempts([quiz])[quiz.id];
  const [saving, setSaving] = useState(false);
  const [again, setAgain] = useState(false);
  const [begun, setBegun] = useState(false);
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
    questions?.length ? <Runner key={n} quiz={quiz} questions={questions} n={n} attempt={attempt} now={now} top={pdf ? <PdfPanel url={pdfUrl} /> : undefined}
      path={`${base}/attempts/${attemptId(user.uid, n)}`} moveFocus={moveFocus} onWrite={mark} onSaving={setSaving} onSent={() => { moveFocus.current = true; setAgain(false); setBegun(false); }} /> : waitPaper
  );

  if (active) return saving && !paper.data && quiz.guarded ? <Status loading /> : runner(active.n ?? 1, active);

  const start = async () => {
    if (!navigator.onLine) { toast('needOnline', true); return; }
    // الاختبار غير المؤقت يبدأ حله مباشرة، ولا تُنشأ محاولة إلا عند التسليم.
    if (!timed) { setBegun(true); moveFocus.current = true; return; }
    const n = attempts.length + 1;
    // مسودة قديمة على الجهاز لا تخص المحاولة الجديدة.
    clearDraft(`${base}/attempts/${attemptId(user.uid, n)}`);
    setSaving(true); mark(); moveFocus.current = true;
    await run(() => store.set(`${base}/attempts/${attemptId(user.uid, n)}`, {
      answers: Array<number>(count).fill(-1), name, startedAt: NOW, savedAt: NOW, leaves: 0, ...(n > 1 ? { n } : {}),
    }));
    setSaving(false); setAgain(false);
  };

  if (saving) return <Status loading />;
  if (canNew && (again || !attempts.length)) {
    if (begun) return runner(attempts.length + 1);
    return <Intro quiz={quiz} state={state} count={count} left={total - attempts.length} questions={quiz.guarded ? undefined : stored} onStart={start} />;
  }
  if (!attempts.length) return <Intro quiz={quiz} state={state} count={count} left={0} onStart={undefined} />;
  const finished = attempts.filter((a) => isFinished(quiz, a, now) || (timed && !a.submittedAt));
  if (!finished.length) return <Status loading />;
  if (quiz.guarded && !paper.data && !paper.error) return <Status loading />;
  return (
    <>
      {key.loading ? <Status loading /> : <Review quiz={quiz} questions={questions ?? []} attempts={finished} answerKey={key.data} moveFocus={moveFocus}
        onNew={canNew ? () => { moveFocus.current = true; setAgain(true); } : undefined} left={total - attempts.length} />}
      {pdf && <PdfPanel url={pdfUrl} />}
    </>
  );
}

/** تفاصيل الاختبار قبل البدء (صفحة 21): أسئلته إن كانت مكشوفة، وبياناته، وزر الأداء. */
function Intro({ quiz, state, count, left, questions, onStart }: { quiz: Quiz; state: ReturnType<typeof windowState>; count: number; left: number; questions?: Quiz['questions']; onStart?(): void }) {
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  const pdf = quiz.kind === 'pdf';
  const Go = lang === 'ar' ? ArrowLeft : ArrowRight;
  const items = useCollection<Item>(quiz.itemIds?.length ? 'items' : null, { where: ['subjectId', '==', quiz.subjectId] });
  const linked = items.data.filter((i) => quiz.itemIds?.includes(i.id));
  const sub = [subjects.nameOf(quiz.subjectId), !pdf && `${count} ${t('questions')}`, Boolean(quiz.duration) && `${quiz.duration} ${t('minutes')}`].filter(Boolean).join(' · ');
  const tag = state === 'open' ? { cls: 'green', text: t('g2TagOpenLong') } : state === 'soon' ? { cls: 'gray', text: t('g2TagSoon') } : { cls: 'red', text: t('closedTag') };
  const visible = Boolean(questions?.length) && !pdf;
  return (
    <div className="g2-page g2-intro">
      <PageHead title={quiz.title} sub={sub} crumb={[t('quizzes'), t('g2DetailsCrumb')]}>
        {onStart && <button type="button" className="btn primary" onClick={onStart}><NIcon name="play" size={16} aria-hidden />{t('g2StartQuiz')}</button>}
      </PageHead>
      <div className="g2-cols">
        <section className="card g2-about">
          <div className="card-head">
            <h2><NIcon name="file-text" size={20} className="ico" aria-hidden />{t(visible ? 'g2QuizQuestions' : 'g2AboutQuiz')}</h2>
            {visible && <Link className="btn small" to={`/quizzes/${quiz.id}/print`}><NIcon name="download" size={16} aria-hidden />{t('g2ExportAll')}</Link>}
          </div>
          {visible ? (
            <ol className="list g2-qs">{questions!.map((q, i) => (
              <li key={i} className="row">
                <span className="tile" aria-hidden="true"><NIcon name="file-text" size={18} /></span>
                <span className="row-main"><span className="row-title" dir="auto"><RichText inline text={q.text} /></span><span className="row-sub">{t('question')} <bdi>{i + 1}</bdi></span></span>
              </li>
            ))}</ol>
          ) : (
            <div className="g2-aboutbody">
              {quiz.description && <RichText text={quiz.description} />}
              {quiz.duration ? <p>{t('timerNote')}</p> : null}
              {quiz.duration ? <p className="muted">{t('leavesNote')}</p> : null}
              {(left ?? 0) === 1 && !quiz.duration && <p className="muted">{t('oneAttempt')}</p>}
              {state === 'soon' && quiz.opensAt ? <p>{t('opensOn')} {stamp(quiz.opensAt, lang)}</p> : null}
              {linked.length > 0 && <p className="g2-links"><span>{t('relatedLectures')}:</span>{linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto">{i.title}</Link>)}</p>}
            </div>
          )}
        </section>
        <aside className="card g2-info">
          <div className="card-head"><h2><NIcon name="clock" size={20} className="ico" aria-hidden />{t('g2QuizData')}</h2></div>
          <dl className="kv">
            {quiz.duration ? <div><dt>{t('g2Duration')}</dt><dd><bdi>{quiz.duration}</bdi> {t('minutes')}</dd></div> : null}
            {!pdf && <div><dt>{t('g2QCount')}</dt><dd><bdi>{count}</bdi></dd></div>}
            <div><dt>{t('g2Type')}</dt><dd>{t(quizTypeKey(quiz))}</dd></div>
            {left > 1 && <div><dt>{t('attemptsLeft')}</dt><dd><bdi>{left}</bdi></dd></div>}
            {Boolean(quiz.pass) && <div><dt>{t('passAt')}</dt><dd><bdi>{quiz.pass}%</bdi></dd></div>}
            <div><dt>{t('g2Status')}</dt><dd><span className={`tag ${tag.cls}`}>{tag.text}</span></dd></div>
          </dl>
          {onStart && <button type="button" className="btn primary g2-go-btn" onClick={onStart}>{t('g2DoQuiz')}<Go size={18} aria-hidden /></button>}
        </aside>
      </div>
    </div>
  );
}
