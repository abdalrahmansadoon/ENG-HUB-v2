import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, BookOpen } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import AskAiButton from '../ai/AskAi';
import { joinContext } from '../../lib/ai';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { today } from '../../lib/dates';
import { startEase } from '../../lib/cards';
import { mistakeCards } from '../../lib/quiz';
import { useFeedback } from '../../ui/feedback';
import { useCards, useDecks } from '../cards/useCards';
import type { Answer, AnswerKey, Attempt, Item, Profile, Question, Quiz } from '../../data/types';
import { formatShort, formatTime } from '../../lib/dates';
import { bestOf, blankAnswer, gradeAttempt, marksOf, passed, resultOf } from '../../lib/quiz';
import { Meter } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { AnswerShow, noFiles, Prompt, useOptions } from './QuestionView';

export const stamp = (ms: number, lang: string) => `${formatShort(ms, lang)} ${formatTime(ms, lang)}`;
export const filesOf = (a: Attempt) => ({ ...noFiles, urls: a.urls ?? [], names: a.names ?? [], slots: a.slots ?? [] });

interface Props { quiz: Quiz; questions: Question[]; attempts: Attempt[]; answerKey: AnswerKey | null; onNew?(): void; left: number; moveFocus: { current: boolean } }

/** عند وجود أخطاء: روابط المحاضرات المرتبطة بالاختبار لإعادة دراستها. */
function Restudy({ quiz }: { quiz: Quiz }) {
  const { t } = usePrefs();
  const items = useCollection<Item>(quiz.itemIds?.length ? 'items' : null, { where: ['subjectId', '==', quiz.subjectId] });
  const linked = items.data.filter((i) => quiz.itemIds?.includes(i.id));
  if (!linked.length) return null;
  return (
    <section className="card pad" aria-label={t('restudy')}>
      <h2>{t('restudy')}</h2>
      <p className="related">{linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto"><BookOpen size={16} aria-hidden /> {i.title}</Link>)}</p>
    </section>
  );
}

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
  const { user, rules3 } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const decks = useDecks();
  const cards = useCards();
  const optionsOf = useOptions();
  // أخطاء هذه المحاولة التي لم تُحفظ بطاقاتها بعد
  const mistakes = answerKey && rules3 ? mistakeCards(quiz.id, questions, graded.marks, answerKey, optionsOf).filter((m) => !cards.data.some((c) => c.id === m.id)) : [];
  // الإجابة كنص: رقم الخيار يصير نصه، والمكتوب كما هو
  const shown = (q: Question, a: Answer | undefined) => (typeof a === 'number' ? optionsOf(q)[a] ?? String(a) : String(a ?? ''));
  const wrong = answerKey ? mistakeCards(quiz.id, questions, graded.marks, answerKey, optionsOf).length : 0;
  const saveMistakes = async () => {
    const entries: [string, Record<string, unknown>][] = [];
    if (!decks.data.some((d) => d.id === 'mistakes')) entries.push([`users/${user.uid}/decks/mistakes`, { name: t('mistakesDeck'), subjectId: quiz.subjectId, createdAt: NOW }]);
    for (const m of mistakes) entries.push([`users/${user.uid}/cards/${m.id}`, {
      front: m.front, back: m.back, image: '', tags: m.tags, difficulty: 'hard', deckId: 'mistakes', ease: startEase.hard,
      interval: 0, due: today(), reviews: 0, lapses: 0, history: [], createdAt: NOW,
    }]);
    await run(() => store.setMany(entries), 'mistakesSaved');
  };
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
      {wrong > 0 && <Restudy quiz={quiz} />}
      {mistakes.length > 0 && rules3 && <button type="button" className="btn tonal" onClick={() => void saveMistakes()}><BookmarkPlus size={18} aria-hidden />{t('saveMistakes')} (<bdi>{mistakes.length}</bdi>)</button>}
      {onNew && <button type="button" className="btn tonal" onClick={onNew}><span>{t('newAttempt')} (<bdi>{left}</bdi>)</span></button>}
      {!answerKey && quiz.kind === 'mcq' && reveal !== 'submit' && <p className="muted">{t(reveal === 'end' ? 'answersLater' : 'answersHidden')}</p>}
      {questions.map((q, n) => (
        <div key={n} className="card question">
          <Prompt question={q} n={questions.length > 1 ? n + 1 : undefined} />
          <AnswerShow own question={q} slot={n} answer={attempt.answers[n] ?? blankAnswer(q)} correct={answerKey?.answers[n]} files={filesOf(attempt)} />
          {(answerKey || attempt.grade) && <p className="q-mark">{graded.marks[n] === null ? t('pendingGrade') : <>{t('mark')}: <bdi>{graded.marks[n]} / {marksOf(q)}</bdi></>}</p>}
          {answerKey && <AskAiButton suggestions={['aiWhy', 'aiExplain', 'aiSteps']} context={joinContext([
            `سؤال من اختبار: ${quiz.title}`, q.text, q.code && `الكود:\n${q.code}`,
            optionsOf(q).length > 0 && `الخيارات:\n${optionsOf(q).map((o, i) => `${i + 1}. ${o}`).join('\n')}`,
            `إجابة الطالب: ${shown(q, attempt.answers[n])}`, `الإجابة الصحيحة: ${shown(q, answerKey.answers[n])}`,
            answerKey.explanations?.[n] && `شرح المعلم: ${answerKey.explanations[n]}`])} />}
          {answerKey?.explanations?.[n] && <div className="given"><span>{t('explanation')}</span><RichText text={answerKey.explanations[n]} /></div>}
        </div>
      ))}
    </>
  );
}
