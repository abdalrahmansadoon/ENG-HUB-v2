import { NIcon, Plus } from '../../ui/brandIcons';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Quiz } from '../../data/types';
import { formatShort, formatTime } from '../../lib/dates';
import { allowed, windowState } from '../../lib/quiz';
import { Empty, PageHead, Status, Select } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import { usePrefs } from '../../ui/prefs';
import AskAiButton from '../ai/AskAi';
import { useCards } from '../cards/useCards';
import { useSubjects } from '../useSubjects';
import QuizForm from './QuizForm';
import { quizTypeKey } from './tags';
import { useMyAttempts, useNow } from './useAttempts';
import { useQuizzes } from './useQuizzes';
import { useStandings, type QuizStanding } from './useResults';

type Tab = 'available' | 'soon' | 'done' | 'mistakes';
const tabs: Tab[] = ['available', 'soon', 'done', 'mistakes'];
const tabKey = { available: 'dQzAvail', soon: 'dQzSoon', done: 'dQzDone', mistakes: 'dQzMist' } as const;
const emptyKey = { available: 'dQzEmptyAvail', soon: 'dQzEmptySoon', done: 'dQzEmptyDone', mistakes: 'dQzMistEmpty' } as const;

/** يوم الأسبوع إن كان قريباً، وإلا التاريخ المختصر. */
function when(ms: number, now: number, lang: string) {
  const near = ms - now < 6 * 864e5 && ms >= now - 864e5;
  const day = near ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long' }).format(ms) : formatShort(ms, lang).split(' ').slice(0, 2).join(' ');
  return { day, time: formatTime(ms, lang) };
}

const pctOf = (s?: QuizStanding) => (s?.best && s.best.total ? Math.round((s.best.earned / s.best.total) * 100) : null);

export default function QuizzesPage() {
  const { can } = useSession();
  const { t, lang } = usePrefs();
  const display = useCollectionView('quizzes');
  const subjects = useSubjects();
  const quizzes = useQuizzes();
  const [params, setParams] = useSearchParams();
  const filter = params.get('subject') ?? '';
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<Tab>('available');
  const now = useNow(30_000);
  const attempts = useMyAttempts(quizzes.data);
  const standings = useStandings(quizzes.data, attempts, now);
  const mistakes = useCards('mistakes');
  const shown = useMemo(() => quizzes.data.filter((q) => !filter || q.subjectId === filter).sort((a, b) => b.createdAt - a.createdAt), [quizzes.data, filter]);

  // كل اختبار في قسم واحد فقط: ما أنهيتَه مكتمل، وما لم يُفتح قادم، وما عداه متاح.
  const section = (q: Quiz): Exclude<Tab, 'mistakes'> => {
    if (standings[q.id]?.finished.length) return 'done';
    const w = windowState(q, now);
    return w === 'soon' ? 'soon' : w === 'closed' ? 'done' : 'available';
  };
  const groups = { available: shown.filter((q) => section(q) === 'available'), soon: shown.filter((q) => section(q) === 'soon'), done: shown.filter((q) => section(q) === 'done') };
  const count = { ...{ available: groups.available.length, soon: groups.soon.length, done: groups.done.length }, mistakes: mistakes.data.length };

  // لوحة الجانب: متوسط النتائج وآخرها، والمقررات الأضعف
  const scored = shown.flatMap((q) => { const p = pctOf(standings[q.id]); return p === null ? [] : [{ q, p, at: standings[q.id]!.best!.at }]; }).sort((a, b) => a.at - b.at);
  const average = scored.length ? Math.round(scored.reduce((n, x) => n + x.p, 0) / scored.length) : null;
  const weak = useMemo(() => {
    const by = new Map<string, number[]>();
    for (const x of scored) by.set(x.q.subjectId, [...(by.get(x.q.subjectId) ?? []), x.p]);
    return [...by].map(([id, list]) => ({ id, avg: Math.round(list.reduce((n, p) => n + p, 0) / list.length) })).filter((x) => x.avg < 70).sort((a, b) => a.avg - b.avg).slice(0, 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scored.map((x) => `${x.q.id}:${x.p}`).join()]);

  const card = (q: Quiz, kind: Exclude<Tab, 'mistakes'>) => {
    const s = standings[q.id];
    const locked = kind === 'soon';
    const total = allowed(q);
    const p = pctOf(s);
    const finishedClosed = kind === 'done' && !s?.finished.length;
    const tone = locked ? 'is-locked' : kind === 'done' ? 'is-done' : q.mode === 'practice' ? 'is-practice' : 'is-exam';
    const ends = kind === 'available' && q.closesAt ? when(q.closesAt, now, lang) : null;
    const opens = locked && q.opensAt ? when(q.opensAt, now, lang) : null;
    const type = quizTypeKey(q);
    return (
      <li key={q.id} className={`qz-card ${tone}`}>
        <span className="qz-tile" aria-hidden="true"><NIcon name={locked ? 'lock' : 'quiz'} size={26} /></span>
        <div className="qz-main">
          <p className="qz-tags">
            <span className={`tag qz-subj tone-${subjects.tone(q.subjectId)}`} dir="auto">{subjects.nameOf(q.subjectId)}</span>
            {ends && <span className="tag qz-warn">{t('dQzEnds')} {ends.day}</span>}
            {opens && <span className="tag qz-plain">{t('dQzOpens')} {opens.day} <bdi>{opens.time}</bdi></span>}
            {type !== 'modeExam' && type !== 'timedTag' && <span className="tag qz-plain">{t(type)}</span>}
            {kind === 'done' && s?.finished.length ? (p !== null ? <span className="tag qz-ok">{t('dQzGot')} · <bdi>{s.best!.earned}/{s.best!.total}</bdi></span> : <span className="tag qz-ok">{t('dQzSent')}</span>) : null}
            {finishedClosed && <span className="tag qz-plain">{t('closedTag')}</span>}
            {can('quizzes', q.subjectId) && <span className={`tag ${q.published ? 'done' : ''}`}>{t(q.published ? 'published' : 'draft')}</span>}
          </p>
          <h2 className="qz-title"><Link to={`/quizzes/${q.id}`} dir="auto">{q.title}</Link></h2>
          <p className="qz-facts">
            {q.kind !== 'pdf' && <span><bdi>{q.count ?? q.questions.length}</bdi> {t('questions')}</span>}
            {Boolean(q.duration) && <span><bdi>{q.duration}</bdi> {t('minutes')}</span>}
            <span>{total === 1 ? t('dQzOneTry') : <><bdi>{total}</bdi> {t('dQzTries')}</>}</span>
            {Boolean(q.pass) && <span>{t('dQzPass')} <bdi>{q.pass}%</bdi></span>}
          </p>
        </div>
        {!locked && !finishedClosed && (
          <Link to={`/quizzes/${q.id}`} className={`btn qz-go${kind !== 'done' && q.mode !== 'practice' && !s?.running ? ' primary' : ''}`}>
            {kind === 'done' ? t('dQzReview') : s?.running ? t('dQzResume') : q.mode === 'practice' ? t('dQzBegin') : t('startQuiz')}
          </Link>
        )}
      </li>
    );
  };

  const bars = scored.slice(-5);
  return (
    <div className="collection-page" data-view={display.view}>
      <PageHead title={t('quizzes')}><p>{t('dQzSub')}</p></PageHead>
      <div className="qz-bar">
        <nav className="tabline" aria-label={t('dQzViews')}>
          {tabs.map((k) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{t(tabKey[k])}{k !== 'mistakes' && <> · <bdi>{count[k]}</bdi></>}</button>)}
        </nav>
        <div className="qz-bar-tools">
          <ViewPicker {...display} />
          <Select aria-label={t('subject')} value={filter} onChange={(e) => setParams(e.target.value ? { subject: e.target.value } : {}, { replace: true })}>
            <option value="">{t('allSubjects')}</option>
            {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
          </Select>
          {can('quizzes') && <button type="button" className="btn" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('dQzCreate')}</button>}
        </div>
      </div>
      <div className="qz-cols">
        <div className="qz-list">
          <Status loading={quizzes.loading} error={quizzes.error} />
          {!quizzes.loading && !quizzes.error && tab !== 'mistakes' && (groups[tab].length
            ? <ul className="qz-cards">{groups[tab].map((q) => card(q, tab))}</ul>
            : <Empty title={t(emptyKey[tab])} />)}
          {tab === 'mistakes' && (mistakes.loading || mistakes.error ? <Status loading={mistakes.loading} error={mistakes.error} />
            : mistakes.data.length ? (
              <section className="qz-mist">
                <ul className="qz-cards">{mistakes.data.map((c) => (
                  <li key={c.id} className="qz-card is-done">
                    <span className="qz-tile" aria-hidden="true"><NIcon name="warning" size={26} /></span>
                    <div className="qz-main"><h2 className="qz-title" dir="auto">{c.front.split('\n')[0]}</h2><p className="qz-facts" dir="auto">{c.back.split('\n')[0]}</p></div>
                  </li>
                ))}</ul>
                <Link to="/cards/mistakes/review" className="btn primary">{t('dQzMistOpen')}</Link>
              </section>
            ) : <Empty title={t('dQzMistEmpty')}><span>{t('dQzMistHint')}</span></Empty>)}
        </div>
        <aside className="qz-side" aria-label={t('dQzAvgOf')}>
          <section className="qz-avg mat pattern-dark">
            <p className="qz-avg-label">{t('dQzAvgLabel')}</p>
            <p className="qz-avg-num"><b dir="ltr"><bdi>{average === null ? '—' : `${average}%`}</bdi></b><span>{t('dQzAvgOf')}</span></p>
            {bars.length ? (
              <ol className="qz-bars" aria-hidden="true">{bars.map((x, i) => <li key={x.q.id} className={i === bars.length - 1 ? 'is-last' : ''} style={{ blockSize: `${Math.max(x.p, 6)}%` }} />)}</ol>
            ) : <p className="qz-avg-empty">{t('dQzNoResults')}</p>}
          </section>
          <section className="qz-weak">
            <h2>{t('dQzWeakTitle')}</h2>
            {weak.length ? <ul>{weak.map((w) => (
              <li key={w.id}>
                <span className="qz-weak-ico" aria-hidden="true"><NIcon name="warning" size={22} /></span>
                <span><strong dir="auto">{subjects.nameOf(w.id)}</strong><small>{t('dQzWeakAvg')} <bdi>{w.avg}%</bdi></small></span>
              </li>
            ))}</ul> : <p className="qz-weak-none">{t('dQzWeakNone')}</p>}
            {weak.length > 0 && <AskAiButton small={false} label={t('dQzAskPlan')} about={t('quizzes')} suggestions={['aiStudyPlan', 'aiQuizMe', 'aiExplain']}
              context={`مقررات متوسطي فيها منخفض: ${weak.map((w) => `${subjects.nameOf(w.id)} ${w.avg}%`).join('، ')}`} />}
          </section>
        </aside>
      </div>
      {adding && <QuizForm subjectId={filter} onClose={() => setAdding(false)} />}
    </div>
  );
}
