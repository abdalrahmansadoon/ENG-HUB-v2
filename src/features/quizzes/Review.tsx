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
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { AnswerShow, noFiles, Prompt, useOptions } from './QuestionView';
import { NIcon } from '../../ui/brandIcons';
import { isAnswered } from '../../lib/quiz';
import { useSubjects } from '../useSubjects';
import type { Head } from './StudentView';

export const stamp = (ms: number, lang: string) => `${formatShort(ms, lang)} ${formatTime(ms, lang)}`;
export const filesOf = (a: Attempt) => ({ ...noFiles, urls: a.urls ?? [], names: a.names ?? [], slots: a.slots ?? [] });

interface Props { quiz: Quiz; questions: Question[]; attempts: Attempt[]; answerKey: AnswerKey | null; onNew?(): void; left: number; moveFocus: { current: boolean }; onHead(h: Head | null): void }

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
export default function Review({ quiz, questions, attempts, answerKey, onNew, left, moveFocus, onHead }: Props) {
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

  const subjects = useSubjects();
  // حالة كل سؤال: صحيح، خاطئ، متروك، جزئي، أو غير معروفة قبل التصحيح
  type St = 'right' | 'wrong' | 'skip' | 'part' | 'none';
  const status = (q: Question, n: number): St => {
    const m = graded.marks[n];
    if (m === null || (!answerKey && !attempt.grade)) return 'none';
    if (m >= marksOf(q)) return 'right';
    if (m > 0) return 'part';
    return isAnswered(q, attempt.answers[n] ?? blankAnswer(q), attempt.slots?.includes(n)) ? 'wrong' : 'skip';
  };
  const sts = questions.map(status);
  const known = sts.some((x) => x !== 'none');
  const nRight = sts.filter((x) => x === 'right').length;
  const nWrong = sts.filter((x) => x === 'wrong' || x === 'part').length;
  const nSkip = sts.filter((x) => x === 'skip').length;
  const [filter, setFilter] = useState<'all' | 'wrong' | 'skip'>('all');
  const took = attempt.startedAt && attempt.submittedAt ? Math.max(1, Math.round((attempt.submittedAt - attempt.startedAt) / 60_000)) : 0;
  const pct = result && result.total ? Math.round((result.earned / result.total) * 100) : null;
  // الأداء حسب الموضوع: أول وسم لكل سؤال
  const topics = new Map<string, { got: number; of: number }>();
  questions.forEach((q, n) => {
    const tag = q.tags?.[0]; const m = graded.marks[n];
    if (!tag || m === null || !known) return;
    const cur = topics.get(tag) ?? { got: 0, of: 0 };
    topics.set(tag, { got: cur.got + m, of: cur.of + marksOf(q) });
  });
  const subline = [subjects.nameOf(quiz.subjectId), attempt.submittedAt ? `${t('dRsSent')} ${stamp(attempt.submittedAt, lang)}` : t('expiredAttempt'), took ? `${t('dRsTook')} ${took} ${t('dRsMin')}` : ''].filter(Boolean).join(' · ');
  useEffect(() => { onHead({ title: `${t('dRsOf')} ${quiz.title}`, sub: subline }); return () => onHead(null); }, [onHead, quiz.title, subline, t]);
  const mine = questions.map((q, n) => ({ q, n, st: sts[n] })).filter(({ st }) => filter === 'all' || (filter === 'wrong' ? st === 'wrong' || st === 'part' : st === 'skip'));
  const R = 64, C = 2 * Math.PI * R;
  const ctx = (q: Question, n: number) => joinContext([
    `سؤال من اختبار: ${quiz.title}`, q.text, q.code && `الكود:\n${q.code}`,
    optionsOf(q).length > 0 && `الخيارات:\n${optionsOf(q).map((o, k) => `${k + 1}. ${o}`).join('\n')}`,
    `إجابة الطالب: ${shown(q, attempt.answers[n])}`, answerKey && `الإجابة الصحيحة: ${shown(q, answerKey.answers[n])}`,
    answerKey?.explanations?.[n] && `شرح المعلم: ${answerKey.explanations[n]}`]);
  const wrongList = questions.flatMap((q, n) => (sts[n] === 'wrong' || sts[n] === 'part' || sts[n] === 'skip' ? [ctx(q, n)] : []));

  return (
    <div className="qz-res">
      {attempts.length > 1 && <div className="attempt-tabs" role="group" aria-label={t('attemptList')}>
        {attempts.map((a, n) => (
          <button key={a.id} type="button" aria-pressed={n === i} onClick={() => setChosen(n)}>
            <span>{t('attemptNo')} <bdi>{n + 1}</bdi></span>
            <strong>{results[n] ? <bdi>{results[n]!.earned} / {results[n]!.total}</bdi> : '–'}</strong>
          </button>
        ))}
      </div>}
      <div className="qz-res-cols">
        <div className="qz-res-main">
          <section ref={card} tabIndex={-1} className="qz-hero mat pattern-dark" aria-label={t('yourScore')}>
            {result && pct !== null ? (
              <>
                <div className="qz-ring" role="img" aria-label={`${t('yourScore')}: ${pct}%`}>
                  <svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r={R} className="bg" /><circle cx="80" cy="80" r={R} className="fg" strokeDasharray={`${(pct / 100) * C} ${C}`} transform="rotate(-90 80 80)" /></svg>
                  <b dir="ltr"><bdi>{pct}%</bdi></b>
                </div>
                <div className="qz-hero-txt">
                  {pass !== null && <span className={`tag ${pass ? 'qz-ok' : 'qz-bad'}`}>{t(pass ? 'passedTag' : 'failedTag')}</span>}
                  <h2>{known ? <><bdi>{nRight}</bdi> {t('of')} <bdi>{questions.length}</bdi> {t('dRsCorrectAns')}</> : <><bdi>{result.earned}</bdi> {t('of')} <bdi>{result.total}</bdi></>}</h2>
                  <p>{[quiz.pass ? `${t('dRsNeed')} ${quiz.pass}%` : '', known && nWrong + nSkip ? `${nWrong + nSkip} ${t('dRsWrong')}/${t('dRsSkipped')}` : '', attempt.leaves ? `${t('leftPage')}: ${attempt.leaves}` : ''].filter(Boolean).join(' · ')}</p>
                  <div className="qz-hero-go">
                    {answerKey && wrongList.length > 0 && <AskAiButton small={false} label={t('dRsExplain')} about={quiz.title} suggestions={['aiWhy', 'aiExplain', 'aiSteps']} context={`أخطائي في اختبار ${quiz.title}:\n\n${wrongList.slice(0, 6).join('\n\n---\n\n')}`} />}
                    {onNew && <button type="button" className="btn qz-ghost" onClick={onNew}>{t('dRsRetry')} (<bdi>{left}</bdi>)</button>}
                  </div>
                </div>
              </>
            ) : <div className="qz-hero-txt"><h2>{t(waiting)}</h2>{onNew && <div className="qz-hero-go"><button type="button" className="btn qz-ghost" onClick={onNew}>{t('dRsRetry')} (<bdi>{left}</bdi>)</button></div>}</div>}
          </section>
          {attempt.grade && (attempt.grade.note || grader.data) && <section className="card pad qz-note">
            {attempt.grade.note && <div className="given"><span>{t('graderNote')}</span><p dir="auto">{attempt.grade.note}</p></div>}
            <p className="muted">{grader.data && <>{t('gradedBy')} <bdi>{grader.data.name}</bdi></>} {attempt.gradedAt ? stamp(attempt.gradedAt, lang) : ''}</p>
          </section>}
          {wrong > 0 && <Restudy quiz={quiz} />}
          {mistakes.length > 0 && rules3 && <button type="button" className="btn tonal qz-save" onClick={() => void saveMistakes()}><BookmarkPlus size={18} aria-hidden />{t('saveMistakes')} (<bdi>{mistakes.length}</bdi>)</button>}
          {!answerKey && quiz.kind === 'mcq' && reveal !== 'submit' && <p className="muted">{t(reveal === 'end' ? 'answersLater' : 'answersHidden')}</p>}
          <section className="qz-rev" aria-label={t('dRsReview')}>
            <header>
              <h2>{t('dRsReview')}</h2>
              {known && <div className="qz-pills" role="group" aria-label={t('dRsReview')}>
                <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('dRsAll')}</button>
                <button type="button" aria-pressed={filter === 'wrong'} onClick={() => setFilter('wrong')}>{t('dRsWrong')} · <bdi>{nWrong}</bdi></button>
                <button type="button" aria-pressed={filter === 'skip'} onClick={() => setFilter('skip')}>{t('dRsSkipped')} · <bdi>{nSkip}</bdi></button>
              </div>}
            </header>
            {mine.length ? mine.map(({ q, n, st }) => (
              <article key={n} className={`qz-rq is-${st}`}>
                <div className="qz-rq-head">
                  <span className={`tag qz-st-${st}`}>{t('dRsQ')} <bdi>{n + 1}</bdi>{st === 'right' ? ` · ${t('dRsRight')}` : st === 'wrong' || st === 'part' ? ` · ${t('dRsWrong')}` : st === 'skip' ? ` · ${t('dRsSkipped')}` : ''}</span>
                  {q.tags?.[0] && <span className="tag qz-plain" dir="auto">{q.tags[0]}</span>}
                </div>
                <Prompt question={q} n={undefined} />
                <AnswerShow own question={q} slot={n} answer={attempt.answers[n] ?? blankAnswer(q)} correct={answerKey?.answers[n]} files={filesOf(attempt)} />
                {(answerKey || attempt.grade) && <p className="q-mark">{graded.marks[n] === null ? t('dRsPendingTag') : <>{t('mark')}: <bdi>{graded.marks[n]} / {marksOf(q)}</bdi></>}</p>}
                {answerKey?.explanations?.[n] && <div className="qz-expl"><NIcon name="lightbulb" size={20} aria-hidden /><RichText text={answerKey.explanations[n]} /></div>}
                {answerKey && <AskAiButton suggestions={['aiWhy', 'aiExplain', 'aiSteps']} context={ctx(q, n)} />}
              </article>
            )) : <p className="muted">{t('dRsNoItems')}</p>}
          </section>
        </div>
        {known && <aside className="qz-res-side">
          <section className="qz-box">
            <h2>{t('dRsDist')}</h2>
            <ul className="qz-dist">
              <li className="r"><span className="ic"><NIcon name="check" size={20} aria-hidden /></span><span>{t('dRsRight')}</span><b><bdi>{nRight}</bdi></b></li>
              <li className="w"><span className="ic"><NIcon name="close" size={20} aria-hidden /></span><span>{t('dRsWrong')}</span><b><bdi>{nWrong}</bdi></b></li>
              <li className="s"><span className="ic"><NIcon name="minus" size={20} aria-hidden /></span><span>{t('dRsSkipped')}</span><b><bdi>{nSkip}</bdi></b></li>
            </ul>
          </section>
          {topics.size > 0 && <section className="qz-box">
            <h2>{t('dRsByTopic')}</h2>
            <ul className="qz-topics">{[...topics].map(([tag, v]) => { const p = v.of ? Math.round((v.got / v.of) * 100) : 0; return (
              <li key={tag} className={p >= 80 ? 'hi' : p >= 60 ? 'mid' : 'lo'}><p><span dir="auto">{tag}</span><b><bdi>{p}%</bdi></b></p><span className="bar" aria-hidden="true"><i style={{ inlineSize: `${p}%` }} /></span></li>
            ); })}</ul>
          </section>}
        </aside>}
      </div>
    </div>
  );
}
