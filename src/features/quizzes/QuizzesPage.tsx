import { ClipboardList, FileText, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import { windowState } from '../../lib/quiz';
import { Empty, PageHead, Status, Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import QuizForm from './QuizForm';
import { stamp } from './Review';
import { quizTypeKey } from './tags';
import { useQuizzes } from './useQuizzes';

export default function QuizzesPage() {
  const { can } = useSession();
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  const quizzes = useQuizzes();
  const [params, setParams] = useSearchParams();
  const filter = params.get('subject') ?? '';
  const [adding, setAdding] = useState(false);
  const shown = quizzes.data.filter((q) => !filter || q.subjectId === filter).sort((a, b) => b.createdAt - a.createdAt);
  return (
    <>
      <PageHead title={t('quizzes')}>{can('quizzes') && <button className="btn tonal small" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('newQuiz')}</button>}</PageHead>
      <div className="filters">
        <Select aria-label={t('subject')} value={filter} onChange={(e) => setParams(e.target.value ? { subject: e.target.value } : {}, { replace: true })}>
          <option value="">{t('allSubjects')}</option>
          {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </Select>
      </div>
      <Status loading={quizzes.loading} error={quizzes.error} />
      {!quizzes.loading && !quizzes.error && !shown.length && <Empty title={t('noQuizzes')} />}
      {shown.length > 0 && <ul className="exam-grid">
        {shown.map((q) => { const state = windowState(q, Date.now()); return (
          <li key={q.id}>
            <Link to={`/quizzes/${q.id}`} className={`card exam tone-${subjects.tone(q.subjectId)}`}>
              <span className="exam-top">
                <span className="chip">{subjects.nameOf(q.subjectId)}</span>
                <span className="exam-tags">
                  {state !== 'open' && <span className="tag">{t(state === 'soon' ? 'soonTag' : 'closedTag')}</span>}
                  {can('quizzes', q.subjectId) && <span className={`tag ${q.published ? 'done' : ''}`}>{t(q.published ? 'published' : 'draft')}</span>}
                </span>
              </span>
              <strong dir="auto">{q.title}</strong>
              <span className="exam-facts">
                <span className="oct small">{q.kind === 'pdf' ? <FileText size={18} aria-hidden /> : <ClipboardList size={18} aria-hidden />}</span>
                {quizTypeKey(q) !== 'modeExam' && <span>{t(quizTypeKey(q))}</span>}
                {q.kind !== 'pdf' && <span><b className="mono"><bdi>{q.count ?? q.questions.length}</bdi></b> {t('questions')}</span>}
                {Boolean(q.duration) && <span><b className="mono"><bdi>{q.duration}</bdi></b> {t('minutes')}</span>}
              </span>
              {state === 'open' && Boolean(q.closesAt) && <span className="exam-foot">{t('closesOn')} {stamp(q.closesAt!, lang)}</span>}
            </Link>
          </li>
        ); })}
      </ul>}
      {adding && <QuizForm subjectId={filter} onClose={() => setAdding(false)} />}
    </>
  );
}
