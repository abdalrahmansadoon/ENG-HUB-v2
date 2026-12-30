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
import { isAnswered, picked, typeOf } from '../../lib/quiz';
import { useSubjects } from '../useSubjects';
import { PageHead } from '../../ui/kit';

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
    <section className="card g2-restudy" aria-label={t('restudy')}>
      <h2>{t('restudy')}</h2>
      <p className="g2-links">{linked.map((i) => <Link key={i.id} to={`/subjects/${i.subjectId}/items/${i.id}`} dir="auto"><BookOpen size={16} aria-hidden /> {i.title}</Link>)}</p>
    </section>
  );
}

/** نتيجة العضو ومراجعة إجاباته (صفحة 23). */
export default function Review({ quiz, questions, attempts, answerKey, onNew, left, moveFocus }: Props) {
  const { t, lang } = usePrefs();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'nearest' });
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
  const subjects = useSubjects();
  // أخطاء هذه المحاولة التي لم تُحفظ بطاقاتها بعد
  const mistakes = answerKey && rules3 ? mistakeCards(quiz.id, questions, graded.marks, answerKey, optionsOf).filter((m) => !cards.data.some((c) => c.id === m.id)) : [];
  // الإجابة كنص: رقم الخيار يصير نصه، والمكتوب كما هو
  const shown = (q: Question, a: Answer | undefined) => {
    if (typeOf(q) === 'multi' && typeof a === 'number') return optionsOf(q).filter((_, k) => picked(a, k)).join('، ');
    return typeof a === 'number' ? (a < 0 ? '' : optionsOf(q)[a] ?? String(a)) : String(a ?? '').split(/[\n|]/).filter(Boolean).join(' / ');
  };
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
  const pct = result && result.total ? Math.round((result.earned / result.total) * 100) : null;
  const rows = questions.map((q, n) => ({ q, n, st: sts[n] })).filter(({ st }) => filter === 'all' || (filter === 'wrong' ? st === 'wrong' || st === 'part' : st === 'skip'));
  const ctx = (q: Question, n: number) => joinContext([
    `سؤال من اختبار: ${quiz.title}`, q.text, q.code && `الكود:\n${q.code}`,
    optionsOf(q).length > 0 && `الخيارات:\n${optionsOf(q).map((o, k) => `${k + 1}. ${o}`).join('\n')}`,
    `إجابة الطالب: ${shown(q, attempt.answers[n])}`, answerKey && `الإجابة الصحيحة: ${shown(q, answerKey.answers[n])}`,
    answerKey?.explanations?.[n] && `شرح المعلم: ${answerKey.explanations[n]}`]);
  const wrongList = questions.flatMap((q, n) => (sts[n] === 'wrong' || sts[n] === 'part' || sts[n] === 'skip' ? [ctx(q, n)] : []));
  const mark = { right: ['check', 'green', 'dRsRight'], part: ['edit', 'amber', 'dRsWrong'], wrong: ['edit', 'amber', 'dRsWrong'], skip: ['minus', 'gray', 'dRsSkipped'], none: ['clock', 'gray', 'dRsPendingTag'] } as const;
  const tagCls = { right: 'green', part: 'amber', wrong: 'red', skip: 'gray', none: 'gray' } as const;

  return (
    <div className="g2-page g2-result">
      <PageHead title={t('g2ResultTitle')} sub={`${quiz.title} · ${subjects.nameOf(quiz.subjectId)}`} crumb={[t('quizzes'), t('g2ResultCrumb')]}>
        <button type="button" className="btn primary" onClick={() => window.print()}><NIcon name="download" size={18} aria-hidden />{t('g2DownloadResult')}</button>
      </PageHead>
      <div ref={top} tabIndex={-1} aria-label={t('yourScore')}>
        {attempts.length > 1 && <div className="tabs g2-attempts" role="group" aria-label={t('attemptList')}>
          {attempts.map((a, n) => (
            <button key={a.id} type="button" aria-pressed={n === i} className={n === i ? 'is-active' : ''} onClick={() => setChosen(n)}>
              {t('attemptNo')} <bdi>{n + 1}</bdi>{results[n] ? <> · <bdi>{results[n]!.earned}/{results[n]!.total}</bdi></> : null}
            </button>
          ))}
        </div>}
        {result && pct !== null ? (
          <div className="g2-stats">
            <div className="card g2-stat"><span className="tile cyan" aria-hidden="true"><NIcon name="chart-bar" size={20} /></span><span><b dir="ltr"><bdi>{pct}%</bdi></b><small>{t('g2Overall')}</small></span></div>
            <div className="card g2-stat"><span className="tile green" aria-hidden="true"><NIcon name="check" size={20} /></span><span><b dir="ltr"><bdi>{known ? `${nRight}/${questions.length}` : `${result.earned}/${result.total}`}</bdi></b><small>{t(known ? 'g2CorrectCount' : 'g2Marks')}</small></span></div>
            <div className="card g2-stat"><span className="tile amber" aria-hidden="true"><NIcon name="file-text" size={20} /></span><span><b><bdi>{known ? nWrong + nSkip : attempt.leaves ?? 0}</bdi></b><small>{t(known ? 'g2WrongCount' : 'leftPage')}</small></span></div>
          </div>
        ) : <div className="card g2-wait"><p>{t(waiting)}</p></div>}
        <div className="g2-actions">
          {pass !== null && <span className={`tag ${pass ? 'green' : 'red'}`}>{t(pass ? 'passedTag' : 'failedTag')}{quiz.pass ? <> · <bdi>{quiz.pass}%</bdi></> : null}</span>}
          {answerKey && wrongList.length > 0 && <AskAiButton small={false} label={t('dRsExplain')} about={quiz.title} suggestions={['aiWhy', 'aiExplain', 'aiSteps']} context={`أخطائي في اختبار ${quiz.title}:\n\n${wrongList.slice(0, 6).join('\n\n---\n\n')}`} />}
          {mistakes.length > 0 && rules3 && <button type="button" className="btn tonal" onClick={() => void saveMistakes()}><BookmarkPlus size={18} aria-hidden />{t('saveMistakes')} (<bdi>{mistakes.length}</bdi>)</button>}
          {onNew && <button type="button" className="btn" onClick={onNew}>{t('dRsRetry')} (<bdi>{left}</bdi>)</button>}
        </div>
      </div>
      {attempt.grade && (attempt.grade.note || grader.data) && <section className="card g2-note">
        {attempt.grade.note && <><h2>{t('graderNote')}</h2><p dir="auto">{attempt.grade.note}</p></>}
        <p className="muted">{grader.data && <>{t('gradedBy')} <bdi>{grader.data.name}</bdi></>} {attempt.gradedAt ? stamp(attempt.gradedAt, lang) : ''}</p>
      </section>}
      {wrong > 0 && <Restudy quiz={quiz} />}
      {!answerKey && quiz.kind === 'mcq' && reveal !== 'submit' && <p className="notice">{t(reveal === 'end' ? 'answersLater' : 'answersHidden')}</p>}
      <section className="card g2-review" aria-label={t('dRsReview')}>
        <div className="card-head">
          <h2><NIcon name="file-text" size={20} className="ico" aria-hidden />{t('dRsReview')}</h2>
          {known && <div className="tabs g2-pills" role="group" aria-label={t('dRsReview')}>
            <button type="button" aria-pressed={filter === 'all'} className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>{t('dRsAll')}</button>
            <button type="button" aria-pressed={filter === 'wrong'} className={filter === 'wrong' ? 'is-active' : ''} onClick={() => setFilter('wrong')}>{t('dRsWrong')} · <bdi>{nWrong}</bdi></button>
            <button type="button" aria-pressed={filter === 'skip'} className={filter === 'skip' ? 'is-active' : ''} onClick={() => setFilter('skip')}>{t('dRsSkipped')} · <bdi>{nSkip}</bdi></button>
          </div>}
        </div>
        {rows.length ? <ul className="list g2-rlist">{rows.map(({ q, n, st }) => {
          const [icon, tone] = mark[st];
          const mine = shown(q, attempt.answers[n]);
          return (
            <li key={n}>
              <details className={`g2-rrow is-${st}`}>
                <summary>
                  <span className={`tile ${tone}`} aria-hidden="true"><NIcon name={icon} size={20} /></span>
                  <span className="row-main">
                    <span className="row-title g2-rq" dir="auto"><RichText inline text={q.text} /></span>
                    <span className="row-sub" dir="auto">{t('dRsYour')}: {mine ? <RichText inline text={mine} /> : '—'}{answerKey && st !== 'right' && <> · {t('dRsRightLbl')}: <RichText inline text={shown(q, answerKey.answers[n])} /></>}</span>
                  </span>
                  <span className={`tag ${tagCls[st]}`}>{t(mark[st][2])}</span>
                </summary>
                <div className="g2-rbody">
                  <Prompt question={q} n={undefined} />
                  <AnswerShow own question={q} slot={n} answer={attempt.answers[n] ?? blankAnswer(q)} correct={answerKey?.answers[n]} files={filesOf(attempt)} />
                  {(answerKey || attempt.grade) && <p className="muted">{graded.marks[n] === null ? t('dRsPendingTag') : <>{t('mark')}: <bdi>{graded.marks[n]} / {marksOf(q)}</bdi></>}</p>}
                  {answerKey?.explanations?.[n] && <div className="notice g2-expl"><NIcon name="lightbulb" size={18} aria-hidden /><RichText text={answerKey.explanations[n]} /></div>}
                  {answerKey && <AskAiButton suggestions={['aiWhy', 'aiExplain', 'aiSteps']} context={ctx(q, n)} />}
                </div>
              </details>
            </li>
          );
        })}</ul> : <p className="muted">{t('dRsNoItems')}</p>}
      </section>
    </div>
  );
}
