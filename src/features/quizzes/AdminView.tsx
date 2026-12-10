import { Check, Download } from '../../ui/brandIcons';
import { useState } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { AnswerKey, Attempt, Profile, Question, Quiz } from '../../data/types';
import { downloadCsv } from '../../lib/download';
import { bestOf, blankAnswer, gradeAttempt, isFinished, marksOf, resultOf, round, totalOf, typeOf } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { Avatar, Dialog, Field, Form, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import { PersonButton } from '../people/Person';
import { AnswerShow, Prompt } from './QuestionView';
import { filesOf, stamp } from './Review';
import { useNow } from './useAttempts';

/** معرف صاحب المحاولة: المحاولات التالية للأولى تنتهي برقمها. */
const ownerOf = (a: Attempt) => (a.n && a.n > 1 ? a.id.slice(0, -`_${a.n}`.length) : a.id);

/** نتائج الأعضاء وتصحيحها. */
export default function AdminView({ quiz, questions, answerKey }: { quiz: Quiz; questions: Question[]; answerKey: AnswerKey }) {
  const store = useStore();
  const { user, isAdmin, rules5 } = useSession();
  // لا يصحح المشرف المساعد محاولته بنفسه.
  const gradable = (a: Attempt) => isAdmin || ownerOf(a) !== user.uid;
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const now = useNow(15_000);
  const attempts = useCollection<Attempt>(`quizzes/${quiz.id}/attempts`);
  const [grading, setGrading] = useState('');

  const rows = attempts.data.map((a) => {
    const finished = isFinished(quiz, a, now);
    return { a, finished, result: finished ? resultOf(quiz, questions, a, answerKey) : null };
  });
  const students = [...new Set(rows.map((r) => ownerOf(r.a)))].map((uid) => {
    const mine = rows.filter((r) => ownerOf(r.a) === uid).sort((x, y) => (x.a.n ?? 1) - (y.a.n ?? 1));
    return { uid, name: mine[mine.length - 1].a.name, mine, best: bestOf(mine.flatMap((r) => (r.result ? [r.result] : []))) };
  }).sort((a, b) => a.name.localeCompare(b.name, lang));
  const pending = rows.filter((r) => r.finished && !r.result);
  const scored = students.flatMap((s) => (s.best ? [s.best] : []));
  const average = scored.length ? round(scored.reduce((n, r) => n + r.earned, 0) / scored.length) : null;
  // محاولات صحيحة آلياً كلها ولم تُعتمد بعد: يحتاجها الطالب حين لا يقرأ المفتاح.
  const releasable = rows.filter((r) => r.finished && !r.a.grade && r.result && gradable(r.a));
  const showRelease = rules5 && (quiz.reveal ?? 'submit') !== 'submit' && releasable.length > 0;

  const release = () => run(async () => {
    for (const { a } of releasable) {
      const graded = gradeAttempt(questions, a, answerKey);
      await store.update(`quizzes/${quiz.id}/attempts/${a.id}`, { grade: { marks: graded.marks.map((m) => m ?? 0), earned: graded.earned, note: '', by: user.uid }, gradedAt: NOW });
    }
  }, 'gradeSaved');
  const csv = () => downloadCsv(quiz.title, [
    [t('studentName'), t('attemptNo'), t('mark'), t('totalMarks'), t('sentOn'), t('leftPage')],
    ...students.flatMap((s) => s.mine.map(({ a, result }, i) => [s.name, i + 1, result?.earned ?? '', totalOf(quiz, questions), a.submittedAt ? stamp(a.submittedAt, lang) : '', a.leaves ?? 0])),
  ]);
  const selected = rows.find((r) => r.a.id === grading);

  return (
    <section className="group">
      <div className="group-head">
        <h2>{t('results')}</h2>
        {rows.length > 0 && <button type="button" className="btn small" onClick={csv}><Download size={16} aria-hidden />{t('exportCsv')}</button>}
      </div>
      <Status loading={attempts.loading} error={attempts.error} />
      {!attempts.loading && !rows.length && <p className="muted">{t('noResults')}</p>}
      {rows.length > 0 && <dl className="quiz-figures">
        <div><dt>{t('submittedCount')}</dt><dd>{students.filter((s) => s.mine.some((r) => r.finished)).length}</dd></div>
        <div><dt>{t('averageScore')}</dt><dd>{average === null ? '–' : <bdi>{average} / {totalOf(quiz, questions)}</bdi>}</dd></div>
        <div><dt>{t('pendingCount')}</dt><dd>{pending.length}</dd></div>
      </dl>}
      {showRelease && <div className="group"><button type="button" className="btn tonal" onClick={release}><Check size={18} aria-hidden />{t('releaseGrades')} (<bdi>{releasable.length}</bdi>)</button><p className="muted">{t('releaseHint')}</p></div>}
      {students.length > 0 && <ul className="card attempt-list">{students.map((s) => (
        <li key={s.uid}>
          <div className="row">
            <PersonButton uid={s.uid} name={s.name} className="row-person"><Avatar name={s.name} size="small" tone={memberTone(s.uid)} /><bdi>{s.name}</bdi></PersonButton>
            {s.best && <strong className="attempt-score"><bdi>{s.best.earned} {t('of')} {s.best.total}</bdi></strong>}
          </div>
          <ul>{s.mine.map(({ a, finished, result }, i) => (
            <li key={a.id}>
              <span className="meta">
                <span>{t('attemptNo')} <bdi>{i + 1}</bdi></span>
                {result && s.mine.length > 1 && <span><bdi>{result.earned} / {result.total}</bdi></span>}
                {a.submittedAt && <span>{stamp(a.submittedAt, lang)}</span>}
                {!finished && <span className="tag">{t('runningNow')}</span>}
                {finished && !result && <span className="tag late">{t('needsGrading')}</span>}
                {a.grade && <span className="tag done">{t('gradedTag')}</span>}
                {Boolean(a.leaves) && <span>{t('leftPage')}: <bdi>{a.leaves}</bdi></span>}
              </span>
              <span className="actions">
                {finished && rules5 && gradable(a) && <button type="button" className={`btn small ${result ? '' : 'primary'}`} aria-label={`${t(a.grade ? 'editGrade' : 'gradeAction')}: ${s.name}`} onClick={() => setGrading(a.id)}>{t(a.grade ? 'editGrade' : 'gradeAction')}</button>}
                {/* تُحذف الأحدث فقط حتى يبقى ترتيب المحاولات متصلاً. */}
                {i === s.mine.length - 1 && <button type="button" className="text-btn" onClick={async () => { if (await confirm('confirmRetry')) await run(() => store.remove(`quizzes/${quiz.id}/attempts/${a.id}`), 'saved'); }}>{t('allowRetry')}</button>}
              </span>
            </li>
          ))}</ul>
        </li>
      ))}</ul>}
      {selected && <GradeDialog quiz={quiz} questions={questions} answerKey={answerKey} attempt={selected.a} onClose={() => setGrading('')} />}
    </section>
  );
}

function GradeDialog({ quiz, questions, answerKey, attempt, onClose }: { quiz: Quiz; questions: Question[]; answerKey: AnswerKey; attempt: Attempt; onClose(): void }) {
  const store = useStore();
  const { user } = useSession();
  const { t, lang } = usePrefs();
  const { run, toast } = useFeedback();
  const log = useLog();
  const [marks, setMarks] = useState<string[]>(() => gradeAttempt(questions, attempt, answerKey).marks.map((m) => (m === null ? '' : String(m))));
  const [note, setNote] = useState(attempt.grade?.note ?? '');
  const grader = useDoc<Profile>(attempt.grade ? `profiles/${attempt.grade.by}` : null);
  const values = marks.map((m) => (m.trim() === '' ? NaN : Number(m)));
  const sum = round(values.reduce((n, v) => n + (Number.isFinite(v) ? v : 0), 0));

  const save = async () => {
    if (values.some((v, i) => !Number.isFinite(v) || v < 0 || v > marksOf(questions[i]))) { toast('errMarks', true); return; }
    const grade = { marks: values, earned: sum, note: note.trim(), by: user.uid };
    if (!(await run(() => store.update(`quizzes/${quiz.id}/attempts/${attempt.id}`, { grade, gradedAt: NOW }), 'gradeSaved'))) return;
    log('quiz.grade', `${quiz.title}: ${attempt.name}`);
    onClose();
  };

  return (
    <Dialog title={`${t('gradeAction')}: ${attempt.name}`} onClose={onClose} className="wide">
      {attempt.grade && grader.data && <p className="muted">{t('gradedBy')} <bdi>{grader.data.name}</bdi> {attempt.gradedAt ? stamp(attempt.gradedAt, lang) : ''}</p>}
      <Form onSubmit={save} submitLabel={t('saveGrade')}>
        {questions.map((q, i) => (
          <div key={i} className="card question">
            <Prompt question={q} n={questions.length > 1 ? i + 1 : undefined} />
            <AnswerShow own={false} question={q} slot={i} answer={attempt.answers[i] ?? blankAnswer(q)} files={filesOf(attempt)}
              correct={typeOf(q) === 'long' || typeOf(q) === 'file' ? undefined : answerKey.answers[i]} />
            <Field label={`${t('awarded')} (${t('of')} ${marksOf(q)})`}>
              <input type="number" inputMode="decimal" min={0} max={marksOf(q)} step="any" dir="ltr" className="mark-input" value={marks[i] ?? ''}
                onChange={(e) => setMarks(marks.map((m, j) => (j === i ? e.target.value : m)))} />
            </Field>
          </div>
        ))}
        <Field label={t('studentNote')} hint={t('optional')}><textarea rows={3} maxLength={2000} dir="auto" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="grade-total" role="status">{t('gradeTotal')}: <bdi>{sum} / {totalOf(quiz, questions)}</bdi></p>
      </Form>
    </Dialog>
  );
}
