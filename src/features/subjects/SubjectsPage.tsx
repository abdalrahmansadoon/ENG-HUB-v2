import { NIcon, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCollection, useSession, useStore } from '../../data/context';
import { defaultSubjects } from '../../data/subjects';
import type { Item, Progress } from '../../data/types';
import { byLecture } from '../../lib/lectures';
import { bucketOf } from '../../lib/tasks';
import { today } from '../../lib/dates';
import { itemKind } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { toneOf } from '../../ui/tone';
import ViewToggle, { type ViewMode } from '../tasks/ViewToggle';
import { useTaskList } from '../tasks/useTaskList';
import { useSubjects } from '../useSubjects';
import { Cover, useCovers, useFavs } from './covers';
import { KindIcon } from './KindIcon';
import SubjectCovers from './SubjectCovers';
import SubjectForm from './SubjectForm';
import { rememberTerm, savedTerm, terms, years } from './terms';

type Filter = 'all' | 'active' | 'done' | 'fav';
const filters: readonly [Filter, 'g1All' | 'g1Studying' | 'g1Completed' | 'g1Favorites'][] = [['all', 'g1All'], ['active', 'g1Studying'], ['done', 'g1Completed'], ['fav', 'g1Favorites']];
const WEEK = 7 * 864e5;

export default function SubjectsPage() {
  const store = useStore();
  const { user, isAdmin } = useSession();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const progress = useCollection<Progress>(`users/${user.uid}/progress`);
  const taskList = useTaskList();
  const { covers } = useCovers();
  const { favs, toggle } = useFavs();
  const [params, setParams] = useSearchParams();
  const [savedYear, savedTermId] = savedTerm();
  const year = params.get('year') ?? savedYear;
  const term = params.get('term') ?? savedTermId;
  const view: ViewMode = params.get('view') === 'grid' ? 'grid' : 'rows';
  const [adding, setAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = subjects.data.filter((s) => s.year === year && s.term === term);
  const studied = new Set(progress.data.map((p) => p.id));
  const needle = search.trim().toLocaleLowerCase();
  const matches = needle
    ? items.data.filter((i) => `${i.title} ${i.group}`.toLocaleLowerCase().includes(needle) && subjects.data.some((s) => s.id === i.subjectId))
    : [];
  const go = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };
  const select = (value: string) => { const [y, tm] = value.split(':'); rememberTerm(y, tm); go({ year: y, term: tm }); };

  // حالة كل مقرر من محاضراته المذاكَرة: يُرشَّح بها ويُوسَم
  const now = Date.now();
  const stats = (id: string) => {
    const own = items.data.filter((i) => i.subjectId === id);
    const lectures = own.filter((i) => i.category === 'lectures').sort(byLecture);
    const done = own.filter((i) => studied.has(i.id)).length;
    const pct = own.length ? Math.round((done / own.length) * 100) : 0;
    const next = lectures.find((i) => !studied.has(i.id));
    const late = taskList.ready.some((x) => x.subjectId === id && bucketOf(x, taskList.mine(x.id), today()) === 'late');
    const fresh = own.some((i) => i.category !== 'lectures' && i.createdAt > now - WEEK && !studied.has(i.id));
    return { own, pct, next, late, fresh };
  };
  const listed = shown.filter((s) => {
    const { pct } = stats(s.id);
    return filter === 'all' || (filter === 'fav' ? favs.has(s.id) : filter === 'done' ? pct === 100 : pct < 100);
  });
  const back = `/subjects?year=${year}&term=${term}`;

  if (params.get('covers')) return <SubjectCovers shown={shown} back={back} />;

  return (
    <div className="g1-page">
      <PageHead title={t('aNavSubjects')} crumb={t('aNavSubjects')} sub={t('g1SubjectsSub')}>
        {isAdmin && <button className="btn primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('g1AddSubject')}</button>}
      </PageHead>
      <div className="g1-bar">
        <div className="tabs g1-tabs" role="group" aria-label={t('rcFilter')}>
          {filters.map(([k, label]) => <button key={k} type="button" aria-pressed={filter === k} className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>{t(label)}</button>)}
        </div>
        <div className="g1-bar-end">
          <button type="button" className="g1-icobtn" aria-pressed={searching} aria-label={t('searchContent')} onClick={() => { setSearching(!searching); setSearch(''); }}><NIcon name="search" size={18} aria-hidden /></button>
          <ViewToggle value={view} onChange={(v) => go({ view: v === 'grid' ? 'grid' : '' })} />
        </div>
      </div>
      {searching && <label className="search g1-search"><NIcon name="search" size={18} aria-hidden />
        <input type="search" autoFocus aria-label={t('searchContent')} placeholder={t('searchContent')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>}
      <label className="g1-filter">
        <NIcon name="filter" size={18} aria-hidden />
        <select aria-label={t('g1Term')} value={`${year}:${term}`} onChange={(e) => select(e.target.value)}>
          {years.flatMap(([y, yk]) => terms.map(([tm, tk]) => <option key={`${y}:${tm}`} value={`${y}:${tm}`}>{t(yk)} · {t(tk)}</option>))}
        </select>
      </label>
      {needle ? (
        <>
          <Status loading={items.loading} error={items.error} />
          {!items.loading && !matches.length && <div className="card"><Empty title={t('noMatches')} /></div>}
          {matches.length > 0 && <ul className="card list">{matches.map((i) => (
            <li key={i.id} className="row">
              <span className={`tile tone-${subjects.tone(i.subjectId)}`}><KindIcon kind={itemKind(i.url)} /></span>
              <Link to={`/subjects/${i.subjectId}/items/${i.id}`} className="row-main"><span className="row-title">{i.title}</span>
                <span className="row-sub">{subjects.nameOf(i.subjectId)} · {t(i.category)}{i.group && ` · ${i.group}`}</span></Link>
            </li>
          ))}</ul>}
        </>
      ) : (
        <>
          <Status loading={subjects.loading} error={subjects.error ?? items.error} />
          {!subjects.loading && !subjects.error && !shown.length && (
            <div className="card"><Empty title={t('noSubjects')}>
              {isAdmin && year === 'prep' && term === '1' && <button className="btn primary"
                onClick={() => run(() => store.setMany(defaultSubjects.map(({ id, ...s }) => [`subjects/${id}`, s])), 'saved')}>{t('addDefaults')}</button>}
            </Empty></div>
          )}
          {shown.length > 0 && !listed.length && <div className="card"><Empty title={t(filter === 'fav' ? 'g1NoFavs' : 'noMatches')} /></div>}
          {listed.length > 0 && <ul className={view === 'grid' ? 'g1-courses is-grid' : 'g1-courses'}>
            {listed.map((s) => {
              const { own, pct, next, late, fresh } = stats(s.id);
              const tone = toneOf(s.order);
              const fav = favs.has(s.id);
              return (
                <li key={s.id} className="g1-course">
                  <Link to={`/subjects/${s.id}`} className={`g1-course-link tone-${tone}`}>
                    <Cover subject={s} url={covers[s.id]} tone={tone} />
                    <span className="g1-cbody">
                      <strong dir="auto">{subjects.label(s)}</strong>
                      <span className="g1-csub" dir="auto">{next ? <>{t('g1NextLecture')} <i aria-hidden>·</i> {next.title}</> : own.length ? t('rcAllDone') : t('noItems')}</span>
                      <span className="g1-cprog" role="meter" aria-label={`${t('progress')}: ${subjects.label(s)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                        <span className="g1-clabel"><span>{t('progress')}</span><b className="mono" dir="ltr">{pct}%</b></span>
                        <span className="progress"><i style={{ inlineSize: `${pct}%` }} /></span>
                      </span>
                      {late ? <span className="tag red g1-ctag">{t('g1LateTask')}</span> : fresh ? <span className="tag cyan g1-ctag">{t('g1NewFile')}</span> : pct === 100 ? <span className="tag green g1-ctag">{t('g1Completed')}</span> : null}
                    </span>
                  </Link>
                  <button type="button" className={fav ? 'g1-fav is-on' : 'g1-fav'} aria-pressed={fav} aria-label={`${t('g1Favorites')}: ${subjects.label(s)}`} onClick={() => toggle(s.id)}><NIcon name="star" size={18} aria-hidden /></button>
                </li>
              );
            })}
          </ul>}
          {shown.length > 0 && <Link to={`/subjects?year=${year}&term=${term}&covers=1`} className="btn g1-custom"><NIcon name="edit" size={16} aria-hidden />{t('g1CustomizeCovers')}</Link>}
        </>
      )}
      {adding && <SubjectForm year={year} term={term} order={Math.max(0, ...subjects.data.map((s) => s.order)) + 1} onClose={() => setAdding(false)} />}
    </div>
  );
}
