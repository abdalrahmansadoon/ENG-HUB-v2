import { Pencil, Printer, Trash2 } from '../../ui/brandIcons';
import QuestionExport from './QuestionExport';
import { Prompt } from './QuestionView';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { AnswerKey, Attempt, Item, Quiz, QuizPaper } from '../../data/types';
import { allowed, totalOf } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { BackLink, Empty, PageHead, Status } from '../../ui/kit';
import ShareButton from '../chat/ShareButton';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { useSubjects } from '../useSubjects';
import AdminView from './AdminView';
import PdfPanel from './PdfPanel';
import QuizForm from './QuizForm';
import { stamp } from './Review';
import StudentView, { type Head } from './StudentView';
import { quizTypeKey } from './tags';

export default function QuizPage() {
  const { quizId = '' } = useParams();
  const quiz = useDoc<Quiz>(`quizzes/${quizId}`);
  const { t } = usePrefs();
  if (quiz.loading || !quiz.data) return <><BackLink to="/quizzes" />{quiz.loading ? <Status loading /> : <Empty page title={t('notFound')} />}</>;
  return <QuizView key={quizId} quiz={quiz.data} />;
}

function QuizView({ quiz }: { quiz: Quiz }) {
  const store = useStore();
  const navigate = useNavigate();
  const { can, rules5Old } = useSession();
  // من يدير هذا الاختبار يرى النتائج ولا يؤديه.
  const manage = can('quizzes', quiz.subjectId);
  const { t, lang } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const subjects = useSubjects();
  const log = useLog();
  const base = `quizzes/${quiz.id}`;
  const [editing, setEditing] = useState(false);
  // عنوان الصفحة للطالب يتبدل مع الحل والنتيجة
  const [head, setHead] = useState<Head | null>(null);
  // المشرف يقرأ المفتاح وورقة الأسئلة المحمية.
  const key = useDoc<AnswerKey>(manage ? `${base}/private/key` : null);
  const paper = useDoc<QuizPaper>(manage && quiz.guarded ? `${base}/private/paper` : null);
  const attempts = useCollection<Attempt>(manage ? `${base}/attempts` : null);
  const questions = quiz.guarded ? paper.data?.questions : quiz.questions;
  const pdfUrl = quiz.guarded ? paper.data?.pdfUrl ?? '' : quiz.pdfUrl;
  const pdf = quiz.kind === 'pdf';
  const ready = !attempts.loading && Boolean(key.data) && Boolean(questions);
  const edit = () => (attempts.data.length ? toast('editLocked', true) : setEditing(true));
  const remove = async () => {
    if (!(await confirm('confirmQuiz'))) return;
    const ok = await run(async () => {
      for (const a of await store.list(`${base}/attempts`)) await store.remove(`${base}/attempts/${a.id}`);
      await store.remove(`${base}/private/key`);
      await store.remove(`${base}/private/paper`);
      await store.remove(base);
    }, 'deleted');
    if (ok) { log('quiz.delete', quiz.title); navigate('/quizzes'); }
  };
  const count = quiz.count ?? quiz.questions.length;
  const total = totalOf(quiz);

  const subline = [!pdf && `${count} ${t('questions')}`, Boolean(quiz.duration) && `${quiz.duration} ${t('minutes')}`, Boolean(quiz.pass) && `${t('dRqPassSub')} ${quiz.pass}%`].filter(Boolean).join(' · ');
  return (
    <>
      {manage ? <>
      <div className="topbar">
        <BackLink to="/quizzes" />
        <div className="tools">
          {quiz.published && <ShareButton to={`/quizzes/${quiz.id}`} title={quiz.title} />}
          <button className={`btn small ${quiz.published ? '' : 'primary'}`} onClick={async () => { if (await run(() => store.update(base, { published: !quiz.published }), 'saved')) log(quiz.published ? 'quiz.unpublish' : 'quiz.publish', quiz.title); }}>{t(quiz.published ? 'unpublish' : 'publish')}</button>
          <button className="icon-btn" aria-label={t('editQuiz')} onClick={edit} disabled={!ready}><Pencil size={18} aria-hidden /></button>
          <button className="icon-btn danger" aria-label={t('delete')} onClick={remove}><Trash2 size={18} aria-hidden /></button>
        </div>
      </div>
      <header className="group qz-head">
        <h1>{quiz.title}</h1>
        <p className="meta">
          <span className={`subject-dot tone-${subjects.tone(quiz.subjectId)}`}>{subjects.nameOf(quiz.subjectId)}</span>
          <span>{t(quizTypeKey(quiz))}</span>
          {!pdf && <span>{t('questions')}: <bdi>{count}</bdi></span>}
          {!pdf && total !== count && <span><bdi>{total}</bdi> {t('marksUnit')}</span>}
          {Boolean(quiz.duration) && <span><bdi>{quiz.duration}</bdi> {t('minutes')}</span>}
          {allowed(quiz) > 1 && <span>{t('attemptsAllowed')}: <bdi>{allowed(quiz)}</bdi></span>}
          {Boolean(quiz.pass) && <span>{t('passAt')} <bdi>{quiz.pass}%</bdi></span>}
          {Boolean(quiz.opensAt) && <span>{t('opensOn')} {stamp(quiz.opensAt!, lang)}</span>}
          {Boolean(quiz.closesAt) && <span>{t('closesOn')} {stamp(quiz.closesAt!, lang)}</span>}
          <span className={`tag ${quiz.published ? 'done' : ''}`}>{t(quiz.published ? 'published' : 'draft')}</span>
        </p>
        {quiz.description && <RichText text={quiz.description} />}
        <Related quiz={quiz} />
      </header>
      </> : <>
        <PageHead title={head?.title ?? quiz.title}><p dir="auto">{head?.sub ?? (subjects.nameOf(quiz.subjectId) + (subline ? ` · ${subline}` : ''))}</p></PageHead>
        <div className="qz-head-tools">
          {head?.exit ? <Link to="/quizzes" className="btn">{t('dRqSaveExit')}</Link> : <BackLink to="/quizzes" />}
          {quiz.published && <ShareButton to={`/quizzes/${quiz.id}`} title={quiz.title} />}
        </div>
        {!head && (quiz.description || (quiz.itemIds?.length ?? 0) > 0) && <div className="qz-about">{quiz.description && <RichText text={quiz.description} />}<Related quiz={quiz} /></div>}
      </>}
      {(manage || !quiz.guarded) && !pdf && Boolean(questions?.length) && <p className="no-print">
        <Link className="text-btn" to={`/quizzes/${quiz.id}/print`}><Printer size={16} aria-hidden />{t('printQuiz')}</Link>
      </p>}
      {(manage || !quiz.guarded) && !pdf && Boolean(questions?.length) && <details className="question-exports no-print">
        <summary>{lang === 'ar' ? 'تصدير سؤال' : 'Export a question'}</summary>
        {questions!.map((question, i) => <section className="card question-export-row" key={i}>
          <Prompt question={question} n={i + 1} /><QuestionExport question={question} number={i + 1} />
        </section>)}
      </details>}
      {manage ? (
        <>
          {rules5Old && <p className="notice">{t('rules5Admin')}</p>}
          {pdf && <PdfPanel url={pdfUrl} />}
          {ready ? <AdminView quiz={quiz} answerKey={key.data!} questions={pdf ? [{ type: 'file', text: t('yourSolution'), imageUrl: '', options: [], marks: total || 10 }] : questions!} />
            : <Status loading={key.loading || paper.loading || attempts.loading} error={key.error ?? paper.error} />}
        </>
      ) : <StudentView quiz={quiz} onHead={setHead} />}
      {editing && key.data && questions && <QuizForm quiz={quiz} subjectId={quiz.subjectId} answerKey={key.data} paper={{ id: 'paper', questions, pdfUrl }} onClose={() => setEditing(false)} />}
    </>
  );
}

/** المحاضرات المرتبطة بالاختبار. */
function Related({ quiz }: { quiz: Quiz }) {
  const { t } = usePrefs();
  const items = useCollection<Item>(quiz.itemIds?.length ? 'items' : null, { where: ['subjectId', '==', quiz.subjectId] });
  const linked = items.data.filter((i) => quiz.itemIds?.includes(i.id));
  if (!linked.length) return null;
  return (
    <p className="related"><span>{t('relatedLectures')}:</span>
      {linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto">{i.title}</Link>)}</p>
  );
}
