import { Printer } from '../../ui/brandIcons';
import { useParams, useSearchParams } from 'react-router-dom';
import { useDoc, useSession } from '../../data/context';
import type { AnswerKey, Question, Quiz, QuizPaper } from '../../data/types';
import { blankAnswer, isText, marksOf, picked, totalOf, typeOf } from '../../lib/quiz';
import { BackLink, Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { useSubjects } from '../useSubjects';
import { Prompt, useOptions } from './QuestionView';

type Mode = 'blank' | 'sheet' | 'answers';

/** ورقة للطباعة أو الحفظ بصيغة PDF من المتصفح: تدعم العربية والمعادلات والصور. */
export default function PrintPage() {
  const { quizId = '' } = useParams();
  const { can } = useSession();
  const { t } = usePrefs();
  const subjects = useSubjects();
  const [params, setParams] = useSearchParams();
  const wanted = params.get('mode');
  const quiz = useDoc<Quiz>(`quizzes/${quizId}`);
  const manage = Boolean(quiz.data) && can('quizzes', quiz.data!.subjectId);
  // الورقة مع الإجابات لمن يدير الاختبار وحده.
  const mode: Mode = wanted === 'sheet' ? 'sheet' : wanted === 'answers' && manage ? 'answers' : 'blank';
  // أسئلة الاختبار المحمي يطبعها المشرف فقط: الطالب يراها بعد البدء داخل صفحة الحل.
  const paper = useDoc<QuizPaper>(manage && quiz.data?.guarded ? `quizzes/${quizId}/private/paper` : null);
  const key = useDoc<AnswerKey>(mode === 'answers' ? `quizzes/${quizId}/private/key` : null);
  const back = <BackLink to={`/quizzes/${quizId}`} />;
  if (quiz.loading || paper.loading || key.loading) return <>{back}<Status loading /></>;
  const questions = quiz.data?.guarded ? paper.data?.questions : quiz.data?.questions;
  if (!quiz.data || !questions?.length || (mode === 'answers' && !key.data)) return <>{back}<Empty page title={t('notFound')} /></>;
  const modes: [Mode, 'paperBlank' | 'paperSheet' | 'paperAnswers'][] = [['blank', 'paperBlank'], ['sheet', 'paperSheet'], ...(manage ? [['answers', 'paperAnswers'] as [Mode, 'paperAnswers']] : [])];

  return (
    <>
      <div className="topbar">
        {back}
        <button type="button" className="btn primary small" onClick={() => print()}><Printer size={18} aria-hidden />{t('printPdf')}</button>
      </div>
      <div className="segmented no-print" role="group" aria-label={t('paperView')}>
        {modes.map(([value, label]) => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setParams({ mode: value }, { replace: true })}>{t(label)}</button>)}
      </div>
      <p className="muted no-print">{t('printPdfHint')}</p>
      <article className="paper">
        <header>
          <h1>{quiz.data.title}</h1>
          <p className="meta"><span>{subjects.nameOf(quiz.data.subjectId)}</span><span><bdi>{totalOf(quiz.data, questions)}</bdi> {t('marksUnit')}</span>
            {Boolean(quiz.data.duration) && <span><bdi>{quiz.data.duration}</bdi> {t('minutes')}</span>}<span>{t(mode === 'sheet' ? 'paperSheet' : mode === 'answers' ? 'paperAnswers' : 'paperBlank')}</span></p>
          {mode !== 'answers' && <p className="paper-name">{t('studentName')}:</p>}
        </header>
        {mode === 'sheet' ? <Sheet questions={questions} /> : questions.map((q, n) => <PaperQuestion key={n} question={q} n={n} answerKey={key.data} />)}
      </article>
    </>
  );
}

function PaperQuestion({ question, n, answerKey }: { question: Question; n: number; answerKey: AnswerKey | null }) {
  const { t } = usePrefs();
  const options = useOptions()(question);
  const type = typeOf(question);
  const answer = answerKey?.answers[n] ?? blankAnswer(question);
  const right = (i: number) => Boolean(answerKey) && (type === 'multi' ? picked(answer, i) : answer === i);
  return (
    <section className="paper-question">
      <Prompt question={question} n={n + 1} />
      <p className="q-mark">{t('mark')}: <bdi>{marksOf(question)}</bdi></p>
      {!isText(type) && <ul className="paper-options">{options.map((o, i) => (
        <li key={i} className={right(i) ? 'right' : ''}><span className={`bubble ${type === 'multi' ? 'square' : ''}`} aria-hidden="true">{right(i) ? '✓' : ''}</span>
          <RichText inline text={o} />{right(i) && <span className="sr">{t('correct')}</span>}</li>
      ))}</ul>}
      {isText(type) && !answerKey && <div className={`paper-lines ${type === 'long' ? 'long' : ''}`} aria-hidden="true" />}
      {isText(type) && answerKey && String(answer).trim() !== '' && <div className="given right"><span>{t('correct')}</span><p dir="auto">{String(answer).split(/[\n|]/).filter(Boolean).join(' / ')}</p></div>}
      {answerKey?.explanations?.[n] && <div className="given"><span>{t('explanation')}</span><RichText text={answerKey.explanations[n]} /></div>}
    </section>
  );
}

/** ورقة الإجابة: دوائر للاختيارات وأسطر للكتابة، دون نص الأسئلة. */
function Sheet({ questions }: { questions: Question[] }) {
  const { t } = usePrefs();
  const options = useOptions();
  return (
    <ol className="answer-sheet">
      {questions.map((q, n) => {
        const type = typeOf(q);
        return (
          <li key={n}>
            <bdi className="q-num">{n + 1}</bdi>
            {isText(type) ? <div className={`paper-lines ${type === 'long' ? 'long' : ''}`} role="img" aria-label={t('typeAnswer')} />
              : <span className="bubbles">{options(q).map((o, i) => <span key={i}><span className={`bubble ${type === 'multi' ? 'square' : ''}`}>{type === 'truefalse' ? '' : i + 1}</span>{type === 'truefalse' && o}</span>)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
