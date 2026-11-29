import { useEffect, useRef, useState } from 'react';
import { useDoc } from '../../data/context';
import type { AnswerKey, Attempt, Profile, Question, Quiz } from '../../data/types';
import { formatShort, formatTime } from '../../lib/dates';
import { bestOf, blankAnswer, gradeAttempt, marksOf, passed, resultOf } from '../../lib/quiz';
import { Meter } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { AnswerShow, noFiles, Prompt } from './QuestionView';

export const stamp = (ms: number, lang: string) => `${formatShort(ms, lang)} ${formatTime(ms, lang)}`;
export const filesOf = (a: Attempt) => ({ ...noFiles, urls: a.urls ?? [], names: a.names ?? [], slots: a.slots ?? [] });

interface Props { quiz: Quiz; questions: Question[]; attempts: Attempt[]; answerKey: AnswerKey | null; onNew?(): void; left: number; moveFocus: { current: boolean } }

/** نتيجة العضو ومراجعة إجاباته. */
export default function Review({ quiz, questions, attempts, answerKey, onNew, left, moveFocus }: Props) {
  const { t, lang } = usePrefs();
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: 'nearest' });
  }, [moveFocus]);
  const results = attempts.map((a) => resultOf(quiz, questions, a, answerKey));
  const best = bestOf(results.flatMap((r, i) => (r ? [{ ...r, i }] : [])));
  const [chosen, setChosen] = useState<number | null>(null);
  const i = Math.min(chosen ?? best?.i ?? attempts.length - 1, attempts.length - 1);
  const attempt = attempts[i];
  const result = results[i];
  const graded = gradeAttempt(questions, attempt, answerKey);
  const pass = result ? passed(quiz, result) : null;
  const grader = useDoc<Profile>(attempt.grade ? `profiles/${attempt.grade.by}` : null);
  const reveal = quiz.reveal ?? 'submit';
  const waiting = questions.length && answerKey ? 'pendingGrade' : reveal === 'submit' && quiz.kind === 'mcq' ? 'pendingGrade' : 'scoreLater';

  return (
    <>
      {attempts.length > 1 && <div className="attempt-tabs" role="group" aria-label={t('attemptList')}>
        {attempts.map((a, n) => (
          <button key={a.id} type="button" aria-pressed={n === i} onClick={() => setChosen(n)}>
            <span>{t('attemptNo')} <bdi>{n + 1}</bdi></span>
            <strong>{results[n] ? <bdi>{results[n]!.earned} / {results[n]!.total}</bdi> : '–'}</strong>
          </button>
        ))}
      </div>}
      <section ref={card} tabIndex={-1} className="card pad quiz-score">
        {result ? (
          <>
            <h2>{t('yourScore')}</h2>
            <Meter value={result.earned} total={result.total} label={t('yourScore')} />
            {pass !== null && <p><span className={`tag ${pass ? 'done' : 'late'}`}>{t(pass ? 'passedTag' : 'failedTag')}</span></p>}
          </>
        ) : <p>{t(waiting)}</p>}
        <p className="meta">
          {attempt.submittedAt ? <span>{t('sentOn')} {stamp(attempt.submittedAt, lang)}</span> : <span>{t('expiredAttempt')}</span>}
          {Boolean(attempt.leaves) && <span>{t('leftPage')}: <bdi>{attempt.leaves}</bdi></span>}
        </p>
        {attempt.grade && <>
          {attempt.grade.note && <div className="given"><span>{t('graderNote')}</span><p dir="auto">{attempt.grade.note}</p></div>}
          <p className="muted">{grader.data && <>{t('gradedBy')} <bdi>{grader.data.name}</bdi></>} {attempt.gradedAt ? stamp(attempt.gradedAt, lang) : ''}</p>
        </>}
      </section>
      {onNew && <button type="button" className="btn tonal" onClick={onNew}><span>{t('newAttempt')} (<bdi>{left}</bdi>)</span></button>}
      {!answerKey && quiz.kind === 'mcq' && reveal !== 'submit' && <p className="muted">{t(reveal === 'end' ? 'answersLater' : 'answersHidden')}</p>}
      {questions.map((q, n) => (
        <div key={n} className="card question">
          <Prompt question={q} n={questions.length > 1 ? n + 1 : undefined} />
          <AnswerShow own question={q} slot={n} answer={attempt.answers[n] ?? blankAnswer(q)} correct={answerKey?.answers[n]} files={filesOf(attempt)} />
          {(answerKey || attempt.grade) && <p className="q-mark">{graded.marks[n] === null ? t('pendingGrade') : <>{t('mark')}: <bdi>{graded.marks[n]} / {marksOf(q)}</bdi></>}</p>}
          {answerKey?.explanations?.[n] && <div className="given"><span>{t('explanation')}</span><RichText text={answerKey.explanations[n]} /></div>}
        </div>
      ))}
    </>
  );
}
