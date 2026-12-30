import { Pencil, Printer, Trash2 } from '../../ui/brandIcons';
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
import StudentView from './StudentView';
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

  const sub = [subjects.nameOf(quiz.subjectId), !pdf && `${count} ${t('questions')}`, Boolean(quiz.duration) && `${quiz.duration} ${t('minutes')}`, Boolean(quiz.pass) && `${t('dRqPassSub')} ${quiz.pass}%`].filter(Boolean).join(' · ');
  // الطالب: الصفحة كلها (تفاصيل، حل، نتيجة) من StudentView بترويستها
  if (!manage) return <StudentView quiz={quiz} />;
  return (
    <div className="g2-page">
      <PageHead title={quiz.title} sub={sub} crumb={[t('quizzes'), t('g2DetailsCrumb')]}>
        {quiz.published && <ShareButton to={`/quizzes/${quiz.id}`} title={quiz.title} />}
        <button type="button" className={`btn ${quiz.published ? '' : 'primary'}`} onClick={async () => { if (await run(() => store.update(base, { published: !quiz.published }), 'saved')) log(quiz.published ? 'quiz.unpublish' : 'quiz.publish', quiz.title); }}>{t(quiz.published ? 'unpublish' : 'publish')}</button>
        <button type="button" className="icon-btn" aria-label={t('editQuiz')} onClick={edit} disabled={!ready}><Pencil size={18} aria-hidden /></button>
        <button type="button" className="icon-btn danger" aria-label={t('delete')} onClick={remove}><Trash2 size={18} aria-hidden /></button>
      </PageHead>
      <section className="card g2-meta">
        <p className="g2-tags">
          <span className={`tag tone-${subjects.tone(quiz.subjectId)}`}>{subjects.nameOf(quiz.subjectId)}</span>
          <span className="tag gray">{t(quizTypeKey(quiz))}</span>
          {!pdf && total !== count && <span className="tag gray"><bdi>{total}</bdi> {t('marksUnit')}</span>}
          {allowed(quiz) > 1 && <span className="tag gray">{t('attemptsAllowed')}: <bdi>{allowed(quiz)}</bdi></span>}
          {Boolean(quiz.opensAt) && <span className="tag gray">{t('opensOn')} {stamp(quiz.opensAt!, lang)}</span>}
          {Boolean(quiz.closesAt) && <span className="tag gray">{t('closesOn')} {stamp(quiz.closesAt!, lang)}</span>}
          <span className={`tag ${quiz.published ? 'green' : 'amber'}`}>{t(quiz.published ? 'published' : 'draft')}</span>
        </p>
        {quiz.description && <RichText text={quiz.description} />}
        <Related quiz={quiz} />
      </section>
      {!pdf && Boolean(questions?.length) && <p className="no-print">
        <Link className="text-btn" to={`/quizzes/${quiz.id}/print`}><Printer size={16} aria-hidden />{t('printQuiz')}</Link>
      </p>}
      {rules5Old && <p className="notice">{t('rules5Admin')}</p>}
      {pdf && <PdfPanel url={pdfUrl} />}
      {ready ? <AdminView quiz={quiz} answerKey={key.data!} questions={pdf ? [{ type: 'file', text: t('yourSolution'), imageUrl: '', options: [], marks: total || 10 }] : questions!} />
        : <Status loading={key.loading || paper.loading || attempts.loading} error={key.error ?? paper.error} />}
      {editing && key.data && questions && <QuizForm quiz={quiz} subjectId={quiz.subjectId} answerKey={key.data} paper={{ id: 'paper', questions, pdfUrl }} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** المحاضرات المرتبطة بالاختبار. */
function Related({ quiz }: { quiz: Quiz }) {
  const { t } = usePrefs();
  const items = useCollection<Item>(quiz.itemIds?.length ? 'items' : null, { where: ['subjectId', '==', quiz.subjectId] });
  const linked = items.data.filter((i) => quiz.itemIds?.includes(i.id));
  if (!linked.length) return null;
  return (
    <p className="g2-links"><span>{t('relatedLectures')}:</span>
      {linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto">{i.title}</Link>)}</p>
  );
}
