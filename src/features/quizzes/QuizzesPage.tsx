import { ArrowLeft, ArrowRight, NIcon, Plus } from '../../ui/brandIcons';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Quiz } from '../../data/types';
import { formatShort } from '../../lib/dates';
import { windowState } from '../../lib/quiz';
import { Empty, PageHead, Select, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import ViewToggle, { type ViewMode } from '../tasks/ViewToggle';
import QuizForm from './QuizForm';
import { useMyAttempts, useNow } from './useAttempts';
import { useQuizzes } from './useQuizzes';
import { useStandings } from './useResults';

type Tab = 'all' | 'available' | 'soon' | 'done';
const tabs: readonly [Tab, 'g2All' | 'g2Avail' | 'g2Soon' | 'g2Done'][] = [['available', 'g2Avail'], ['soon', 'g2Soon'], ['done', 'g2Done'], ['all', 'g2All']];
const emptyKey = { all: 'dQzEmptyAvail', available: 'dQzEmptyAvail', soon: 'dQzEmptySoon', done: 'dQzEmptyDone' } as const;

/** يوم الأسبوع إن كان قريباً، وإلا التاريخ المختصر. */
function dayOf(ms: number, now: number, lang: string) {
  const near = ms - now < 6 * 864e5 && ms >= now - 864e5;
  return near ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long' }).format(ms) : formatShort(ms, lang).split(' ').slice(0, 2).join(' ');
}

/** الاختبارات: قائمة صفوف أو مصفوفة، بتبويب الحالة وبحث وتصفية بالمقرر. */
export default function QuizzesPage() {
  const { can } = useSession();
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  const quizzes = useQuizzes();
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [tools, setTools] = useState<'' | 'search' | 'filter'>('');
  const now = useNow(30_000);
  const attempts = useMyAttempts(quizzes.data);
  const standings = useStandings(quizzes.data, attempts, now);
  const tab = (tabs.some(([k]) => k === params.get('f')) ? params.get('f') : 'available') as Tab;
  const subject = params.get('subject') ?? '';
  const view: ViewMode = params.get('view') === 'grid' ? 'grid' : 'rows';
  const q = (params.get('q') ?? '').trim().toLowerCase();
  const set = (key: string, value: string, off: string) => {
    const next = new URLSearchParams(params);
    if (value === off) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const Go = lang === 'ar' ? ArrowLeft : ArrowRight;

  // كل اختبار في قسم واحد: ما أنهيتَه مكتمل، وما لم يُفتح قادم، وما عداه متاح.
  const section = (x: Quiz): Exclude<Tab, 'all'> => {
    if (standings[x.id]?.finished.length) return 'done';
    const w = windowState(x, now);
    return w === 'soon' ? 'soon' : w === 'closed' ? 'done' : 'available';
  };
  const scoped = useMemo(() => quizzes.data.filter((x) => (!subject || x.subjectId === subject) && (!q || x.title.toLowerCase().includes(q))).sort((a, b) => b.createdAt - a.createdAt), [quizzes.data, subject, q]);
  const shown = scoped.filter((x) => tab === 'all' || section(x) === tab);

  const meta = (x: Quiz) => {
    const kind = section(x);
    const parts = [subjects.nameOf(x.subjectId)];
    if (kind === 'soon' && x.opensAt) parts.push(dayOf(x.opensAt, now, lang));
    else {
      if (x.kind !== 'pdf') parts.push(`${x.count ?? x.questions.length} ${t('questions')}`);
      if (x.duration) parts.push(`${x.duration} ${t('minutes')}`);
    }
    return parts;
  };
  const tagOf = (x: Quiz): { cls: string; text: string } => {
    const kind = section(x);
    const s = standings[x.id];
    if (kind === 'done') return s?.best && s.best.total ? { cls: 'green', text: `${Math.round((s.best.earned / s.best.total) * 100)}%` } : { cls: 'green', text: t('g2TagDone') };
    if (kind === 'soon') return { cls: 'gray', text: t('g2TagSoon') };
    return x.mode === 'practice' ? { cls: 'gray', text: t('g2TagPractice') } : { cls: 'cyan', text: t('g2TagOpen') };
  };
  const item = (x: Quiz) => ({ x, parts: meta(x), tag: tagOf(x), tint: x.mode === 'practice' ? 'is-practice' : '' });

  return (
    <div className="g2-page">
      <PageHead title={t('quizzes')} sub={t('g2QuizSub')}>
        {can('quizzes') && <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('dQzCreate')}</button>}
      </PageHead>
      <div className="g2-bar">
        <div className="tabs g2-tabs" role="group" aria-label={t('dQzViews')}>
          {tabs.map(([k, key]) => <button key={k} type="button" aria-pressed={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => set('f', k, 'available')}>{t(key)}</button>)}
        </div>
        <div className="g2-bar-end">
          <button type="button" className={`g2-icobtn${tools === 'search' || q ? ' is-on' : ''}`} aria-label={t('g2Search')} aria-expanded={tools === 'search'} onClick={() => setTools(tools === 'search' ? '' : 'search')}><NIcon name="search" size={18} aria-hidden /></button>
          <button type="button" className={`g2-icobtn${tools === 'filter' || subject ? ' is-on' : ''}`} aria-label={t('g2Filter')} aria-expanded={tools === 'filter'} onClick={() => setTools(tools === 'filter' ? '' : 'filter')}><NIcon name="filter" size={18} aria-hidden /></button>
          <ViewToggle value={view} onChange={(v) => set('view', v, 'rows')} />
        </div>
      </div>
      {tools === 'search' && <label className="search g2-tool"><NIcon name="search" size={18} aria-hidden /><input type="search" autoFocus value={params.get('q') ?? ''} placeholder={t('g2SearchPh')} aria-label={t('g2Search')} onChange={(e) => set('q', e.target.value, '')} /></label>}
      {tools === 'filter' && <div className="g2-tool">
        <Select aria-label={t('subject')} value={subject} onChange={(e) => set('subject', e.target.value, '')}>
          <option value="">{t('allSubjects')}</option>
          {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </Select>
      </div>}
      <Status loading={quizzes.loading} error={quizzes.error} />
      {!quizzes.loading && !quizzes.error && (shown.length ? (view === 'rows' ? (
        <ul className="g2-qlist">{shown.map(item).map(({ x, parts, tag, tint }) => (
          <li key={x.id}>
            <Link to={`/quizzes/${x.id}`} className={`card g2-qrow ${tint}`}>
              <span className="tile g2-qtile" aria-hidden="true"><NIcon name="file-text" size={20} /></span>
              <span className="g2-qmain"><strong dir="auto">{x.title}</strong><span className="g2-qsub" dir="auto">{parts.map((p, i) => <span key={i}>{p}</span>)}</span></span>
              <span className={`tag ${tag.cls}`}><bdi>{tag.text}</bdi></span>
              <Go size={18} className="g2-go" aria-hidden />
            </Link>
          </li>
        ))}</ul>
      ) : (
        <ul className="g2-qgrid">{shown.map(item).map(({ x, parts, tag, tint }) => (
          <li key={x.id}>
            <Link to={`/quizzes/${x.id}`} className={`card g2-qcard ${tint}`}>
              <span className="tile g2-qtile" aria-hidden="true"><NIcon name="file-text" size={20} /></span>
              <strong dir="auto">{x.title}</strong>
              <span className="g2-qsub" dir="auto">{parts.map((p, i) => <span key={i}>{p}</span>)}</span>
              <span className={`tag ${tag.cls}`}><bdi>{tag.text}</bdi></span>
            </Link>
          </li>
        ))}</ul>
      )) : <div className="card"><Empty title={t(q || subject ? 'noMatches' : emptyKey[tab])} /></div>)}
      {adding && <QuizForm subjectId={subject} onClose={() => setAdding(false)} />}
    </div>
  );
}
