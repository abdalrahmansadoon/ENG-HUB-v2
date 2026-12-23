import { Plus } from '../../ui/brandIcons';
import { Pencil, SlidersHorizontal, Star } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useCollection, useSession, useStore } from '../../data/context';
import { defaultSubjects } from '../../data/subjects';
import type { Item, Progress } from '../../data/types';
import { itemKind } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Empty, PageHead, Status, Select } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import CompactSearch from '../../ui/CompactSearch';
import SubjectCover from '../../ui/SubjectCover';
import SubjectCoverPicker from '../../ui/SubjectCoverPicker';
import { byLecture } from '../../lib/lectures';
import { usePrefs } from '../../ui/prefs';
import { toneOf } from '../../ui/tone';
import { useSubjects } from '../useSubjects';
import { KindIcon } from './KindIcon';
import SubjectForm from './SubjectForm';
import { rememberTerm, savedTerm, terms, years } from './terms';

export default function SubjectsPage() {
  const store = useStore();
  const { user, isAdmin } = useSession();
  const { t, lang } = usePrefs();
  const display = useCollectionView('subjects');
  const favoriteKey = `enghub.subjectFavorites.${user.uid}`;
  const coverKey = `enghub.subjectCovers.${user.uid}`;
  const [covers, setCovers] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(coverKey) ?? '{}') as Record<string, string>; } catch { return {}; }
  });
  const [coverError, setCoverError] = useState(false);
  const [editingCovers, setEditingCovers] = useState(false);
  const changeCover = (id: string, value: string) => {
    const next = { ...covers };
    if (value) next[id] = value; else delete next[id];
    try { localStorage.setItem(coverKey, JSON.stringify(next)); setCovers(next); setCoverError(false); }
    catch { setCoverError(true); }
  };
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; }
    catch { return []; }
  });
  const toggleFavorite = (id: string) => setFavorites((old) => {
    const next = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    try { localStorage.setItem(favoriteKey, JSON.stringify(next)); } catch { /* storage unavailable */ }
    return next;
  });
  const { run } = useFeedback();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const progress = useCollection<Progress>(`users/${user.uid}/progress`);
  const [params, setParams] = useSearchParams();
  const [savedYear, savedTermId] = savedTerm();
  const year = params.get('year') ?? savedYear;
  const term = params.get('term') ?? savedTermId;
  const [adding, setAdding] = useState(false);
  const shown = subjects.data.filter((s) => s.year === year && s.term === term);
  const studied = new Set(progress.data.map((p) => p.id));
  const [search, setSearch] = useState('');
  const needle = search.trim().toLocaleLowerCase();
  const matches = needle
    ? items.data.filter((i) => `${i.title} ${i.group}`.toLocaleLowerCase().includes(needle) && subjects.data.some((s) => s.id === i.subjectId))
    : [];
  const select = (key: 'year' | 'term', value: string) => {
    const next = { year, term, [key]: value };
    rememberTerm(next.year, next.term);
    setParams(next, { replace: true });
  };

  const [filter, setFilter] = useState<'all' | 'active' | 'done' | 'favorites'>('all');
  // حالة كل مقرر من محاضراته المذاكَرة: يُرشَّح بها ويُوسَم
  const stats = (id: string) => {
    const own = items.data.filter((i) => i.subjectId === id);
    const lectures = own.filter((i) => i.category === 'lectures').sort(byLecture);
    const done = own.filter((i) => studied.has(i.id)).length;
    const pct = own.length ? Math.round((done / own.length) * 100) : 0;
    const next = lectures.find((i) => !studied.has(i.id));
    return { own, lectures, pct, next, at: next ? lectures.indexOf(next) + 1 : 0 };
  };
  const listed = shown.filter((s) => { const { pct } = stats(s.id); return filter === 'all' || (filter === 'favorites' ? favorites.includes(s.id) : filter === 'done' ? pct === 100 : pct < 100); });
  const yearLabel = t(years.find(([v]) => v === year)?.[1] ?? 'yearPrep');
  const termLabel = t(terms.find(([v]) => v === term)?.[1] ?? 'term1');

  return (
    <div className="collection-page" data-view={display.view}>
      <PageHead title={t('aNavSubjects')}><p>{lang === 'ar' ? 'مقررات الفصل الدراسي وتقدمك فيها.' : 'Your courses and progress this term.'}</p></PageHead>
      {coverError && <p role="alert">{lang === 'ar' ? 'تعذر حفظ الصورة على هذا الجهاز.' : 'Could not save the image on this device.'}</p>}
      <div className="c-toolbar">
        <div className="c-chips" role="group" aria-label={t('rcFilter')}>
          {(['all', 'active', 'done'] as const).map((k) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t(k === 'all' ? 'rcAllSubjects' : k === 'active' ? 'rcActive' : 'rcDone')}</button>)}
          <button type="button" aria-pressed={filter === 'favorites'} onClick={() => setFilter('favorites')}>{lang === 'ar' ? 'المفضلة' : 'Favorites'}</button>
        </div>
        <CompactSearch label={t('searchContent')} value={search} onChange={setSearch} />
        <ViewPicker {...display} />
        {!needle && <details className="course-period">
          <summary title={`${yearLabel} · ${termLabel}`} aria-label={`${t('year')} / ${t('term')}`}><SlidersHorizontal size={18} aria-hidden /></summary>
          <div className="filters">
          <Select aria-label={t('year')} value={year} onChange={(e) => select('year', e.target.value)}>{years.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}</Select>
          <Select aria-label={t('term')} value={term} onChange={(e) => select('term', e.target.value)}>{terms.map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}</Select>
          </div>
        </details>}
        {isAdmin && <button className="btn small c-add" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('addSubject')}</button>}
      </div>
      {needle ? (
        <>
          <Status loading={items.loading} error={items.error} />
          {!items.loading && !matches.length && <Empty title={t('noMatches')} />}
          {matches.length > 0 && <ul className="card">{matches.map((i) => (
            <li key={i.id}>
              <Link to={`/subjects/${i.subjectId}/items/${i.id}`} className="row link">
                <span className={`tile tone-${subjects.tone(i.subjectId)}`}><KindIcon kind={itemKind(i.url)} /></span>
                <span className="row-main"><strong>{i.title}</strong>
                  <span className="meta"><span>{subjects.nameOf(i.subjectId)}</span><span>{t(i.category)}</span>{i.group && <span>{i.group}</span>}</span></span>
              </Link>
            </li>
          ))}</ul>}
        </>
      ) : (
        <>
          <Status loading={subjects.loading} error={subjects.error ?? items.error} />
          {!subjects.loading && !subjects.error && !shown.length && (
            <Empty title={t('noSubjects')}>
              {isAdmin && year === 'prep' && term === '1' && <button className="btn primary"
                onClick={() => run(() => store.setMany(defaultSubjects.map(({ id, ...s }) => [`subjects/${id}`, s])), 'saved')}>{t('addDefaults')}</button>}
            </Empty>
          )}
          {shown.length > 0 && !listed.length && <Empty title={t('noMatches')} />}
          {listed.length > 0 && <ul className="c-courses">
            {listed.map((s, n) => {
              const { own, pct, next, at } = stats(s.id);
              return (
                <li key={s.id}>
                  <Link to={`/subjects/${s.id}`} className={`c-course tone-${toneOf(s.order)}`}>
                    <SubjectCover index={s.order} icon={s.icon} src={covers[s.id]} />
                    <span className="c-body">
                      <span className="c-tags">
                        {pct === 100 ? <span className="b-pill is-green">{t('rcDone')}</span> : pct > 0 && <span className="b-pill is-blue">{t('rcActive')}</span>}
                      </span>
                      <strong dir="auto">{subjects.label(s)}</strong>
                      <span className="c-meta" dir="auto">{next ? <>{t('rcLecture')} <bdi>{at}</bdi> · {next.title}</> : own.length ? t('rcAllDone') : t('noItems')}</span>
                      <span className="c-prog" role="meter" aria-label={`${t('progress')}: ${subjects.label(s)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                        <span className="c-prog-label"><span>{t('progress')}</span><b className="mono" dir="ltr">{pct}%</b></span>
                        <span className="c-bar"><i className={pct === 100 ? 'is-done' : n % 2 ? 'is-2' : ''} style={{ inlineSize: `${pct}%` }} /></span>
                      </span>
                    </span>
                  </Link>
                  {editingCovers && <SubjectCoverPicker value={covers[s.id]} onChange={(value) => changeCover(s.id, value)} />}
                  <button type="button" className="subject-fav" aria-label={lang === 'ar' ? 'المفضلة' : 'Favorite'} aria-pressed={favorites.includes(s.id)} onClick={() => toggleFavorite(s.id)}><Star size={20} aria-hidden /></button>
                </li>
              );
            })}
          </ul>}
          {listed.length > 0 && <button type="button" className="btn small cover-mode" aria-pressed={editingCovers} onClick={() => setEditingCovers(!editingCovers)}>
            <Pencil size={16} aria-hidden />{lang === 'ar' ? (editingCovers ? 'إنهاء التخصيص' : 'تخصيص صور المقررات') : (editingCovers ? 'Finish editing' : 'Customize course images')}
          </button>}
        </>
      )}
      {adding && <SubjectForm year={year} term={term} order={Math.max(0, ...subjects.data.map((s) => s.order)) + 1} onClose={() => setAdding(false)} />}
    </div>
  );
}
