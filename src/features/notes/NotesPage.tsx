import { NIcon } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AskAiButton from '../ai/AskAi';
import { useCollection } from '../../data/context';
import type { Item } from '../../data/types';
import { normalize } from '../../lib/search';
import { Empty, Select, Status } from '../../ui/kit';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import G3Head from '../cards/Head';
import ViewToggle, { type ViewMode } from '../tasks/ViewToggle';
import { useSubjects } from '../useSubjects';
import { usePins } from './pins';
import { useNotes } from './useNotes';

type Tab = 'all' | 'pinned' | 'linked';
const tabs: [Tab, 'g1All' | 'g3Pinned' | 'g3Linked'][] = [['all', 'g1All'], ['pinned', 'g3Pinned'], ['linked', 'g3Linked']];

/** الملاحظات: صفوف أو مصفوفة، بتبويب الكل/المثبتة/المرتبطة وبحث وتصفية بالمقرر. */
function List() {
  const { t, lang } = usePrefs();
  const notes = useNotes();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const pins = usePins();
  const [params, setParams] = useSearchParams();
  const [tools, setTools] = useState<'' | 'search' | 'filter'>('');
  const tab = (tabs.some(([k]) => k === params.get('f')) ? params.get('f') : 'all') as Tab;
  const view: ViewMode = params.get('view') === 'grid' ? 'grid' : 'rows';
  const subject = params.get('subject') ?? '';
  const tag = params.get('tag') ?? '';
  const q = params.get('q') ?? '';
  const set = (key: string, value: string, off = '') => {
    const next = new URLSearchParams(params);
    if (value === off) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const Go = lang === 'ar' ? 'arrow-left' : 'arrow-right';
  const words = normalize(q).split(' ').filter(Boolean);
  const found = notes.data.filter((n) => (!subject || n.subjectId === (subject === 'general' ? '' : subject))
    && (!tag || n.tags.includes(tag))
    && (tab === 'all' || (tab === 'pinned' ? pins.isPinned(n.id) : !!n.itemId))
    && words.every((w) => normalize(`${n.title} ${n.body} ${n.tags.join(' ')}`).includes(w)));
  const tags = [...new Set(notes.data.flatMap((n) => n.tags))].sort();
  const lecture = (id: string) => items.data.find((i) => i.id === id)?.title;

  if (notes.loading || notes.error) return <Status loading={notes.loading} error={notes.error} />;
  if (!notes.data.length) return <div className="card"><Empty title={t('noNotes')}><span>{t('noNotesHint')}</span><Link className="btn primary" to="/notes/new">{t('newNote')}</Link></Empty></div>;
  const rowOf = (n: (typeof found)[number], i: number) => {
    const pinned = pins.isPinned(n.id);
    const sub = [subjects.nameOf(n.subjectId), n.itemId ? lecture(n.itemId) : ''].filter(Boolean);
    return { n, pinned, sub, tint: i % 2 ? 'cyan' : 'blue' };
  };
  const rows = found.map(rowOf);
  return (
    <>
      <div className="g3-bar">
        <div className="tabs" role="group" aria-label={t('notes')}>
          {tabs.map(([k, key]) => <button key={k} type="button" aria-pressed={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => set('f', k, 'all')}>{t(key)}</button>)}
        </div>
        <div className="g3-bar-end">
          <button type="button" className={`g3-icobtn${tools === 'search' || q ? ' is-on' : ''}`} aria-label={t('g2Search')} aria-expanded={tools === 'search'} onClick={() => setTools(tools === 'search' ? '' : 'search')}><NIcon name="search" size={18} aria-hidden /></button>
          <button type="button" className={`g3-icobtn${tools === 'filter' || subject || tag ? ' is-on' : ''}`} aria-label={t('g2Filter')} aria-expanded={tools === 'filter'} onClick={() => setTools(tools === 'filter' ? '' : 'filter')}><NIcon name="filter" size={18} aria-hidden /></button>
          <ViewToggle value={view} onChange={(v) => set('view', v, 'rows')} />
        </div>
      </div>
      {tools === 'search' && <label className="search g3-tool"><NIcon name="search" size={18} aria-hidden /><input type="search" autoFocus value={q} placeholder={t('searchNotes')} aria-label={t('searchNotes')} onChange={(e) => set('q', e.target.value)} /></label>}
      {tools === 'filter' && <div className="g3-tool g3-filters">
        <Select aria-label={t('subject')} value={subject} onChange={(e) => set('subject', e.target.value)}>
          <option value="">{t('allSubjects')}</option>
          {subjects.data.filter((s) => notes.data.some((n) => n.subjectId === s.id)).map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
          {notes.data.some((n) => !n.subjectId) && <option value="general">{t('general')}</option>}
        </Select>
        {tags.length > 0 && <div className="chips" role="group" aria-label={t('tag')}>{tags.map((x) => <button key={x} type="button" className={`tag ${tag === x ? 'blue' : ''}`} aria-pressed={tag === x} onClick={() => set('tag', tag === x ? '' : x)}>#{x}</button>)}</div>}
      </div>}
      <p className="sr" role="status">{t('found')}: {found.length}</p>
      {!rows.length ? <div className="card"><Empty title={t(tab === 'pinned' && !q && !subject && !tag ? 'g3NoPinned' : 'noMatches')} /></div> : view === 'rows' ? (
        <ul className="g3-nlist">{rows.map(({ n, pinned, sub, tint }) => (
          <li key={n.id}><Link to={`/notes/${n.id}`} className="card g3-nrow">
            <span className={`tile ${tint}`} aria-hidden="true"><NIcon name="notebook" size={20} /></span>
            <span className="g3-nmain"><strong dir="auto">{n.title || t('untitled')}</strong><span className="g3-sub" dir="auto">{sub.join(' · ')}</span></span>
            <span className={`tag ${pinned ? 'cyan' : 'gray'}`}>{t(pinned ? 'g3PinnedTag' : 'g3NoteTag')}</span>
            <NIcon name={Go} size={18} className="g3-go" aria-hidden />
          </Link></li>
        ))}</ul>
      ) : (
        <ul className="g3-ngrid">{rows.map(({ n, pinned, sub, tint }) => (
          <li key={n.id}><Link to={`/notes/${n.id}`} className="card g3-ncard">
            <span className={`tile ${tint}`} aria-hidden="true"><NIcon name="notebook" size={20} /></span>
            <strong dir="auto">{n.title || t('untitled')}</strong>
            <span className="g3-sub" dir="auto">{sub.join(' · ')}</span>
            <span className={`tag ${pinned ? 'cyan' : 'gray'}`}>{t(pinned ? 'g3PinnedTag' : 'g3NoteTag')}</span>
          </Link></li>
        ))}</ul>
      )}
      <div className="g3-foot"><AskAiButton hint={t('g3AskNotes')} about={t('notes')} suggestions={['aiExplain', 'aiExample']} /></div>
    </>
  );
}

export default function NotesPage() {
  const { t } = usePrefs();
  return (
    <div className="g3-page">
      <G3Head title={t('notes')} sub={t('g3NotesSub')} crumb={['Enghub', t('notes')]}>
        <Link to="/notes/new" className="btn primary"><NIcon name="check" size={18} aria-hidden />{t('g3NewNote')}</Link>
      </G3Head>
      <NeedsRules><List /></NeedsRules>
    </div>
  );
}
