import { NotebookPen, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatTime } from '../../lib/dates';
import { splitMath } from '../../lib/math';
import { normalize } from '../../lib/search';
import { Empty, PageHead, Status } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import CompactSearch from '../../ui/CompactSearch';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { agoLabel } from '../cards/labels';
import { useSubjects } from '../useSubjects';
import { useNotes } from './useNotes';

function List() {
  const { t, lang } = usePrefs();
  const display = useCollectionView('notes');
  const notes = useNotes();
  const subjects = useSubjects();
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const subject = params.get('subject') ?? '';
  const tag = params.get('tag') ?? '';
  // المعادلات لا تُقرأ بصيغتها المكتوبة، فنشير إليها فقط.
  const preview = (body: string) => splitMath(body).map((p) => (p.type === 'text' ? p.value.replace(/\*\*|__/g, '') : `[${t('equation')}]`)).join('').slice(0, 180);
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };
  const words = normalize(text).split(' ').filter(Boolean);
  const found = notes.data.filter((n) => (!subject || n.subjectId === (subject === 'general' ? '' : subject))
    && (!tag || n.tags.includes(tag))
    && words.every((w) => normalize(`${n.title} ${n.body} ${n.tags.join(' ')}`).includes(w)));
  const tags = [...new Set(notes.data.flatMap((n) => n.tags))].sort();
  const used = subjects.data.filter((s) => notes.data.some((n) => n.subjectId === s.id));
  const count = (id: string) => notes.data.filter((n) => n.subjectId === id).length;
  // وقت آخر تعديل: اليوم بساعته، وغيره بعدد الأيام.
  const when = (at: number) => { const d = agoLabel(t, at); return d === t('eToday') ? `${d} ${formatTime(at, lang)}` : d; };

  if (notes.loading || notes.error) return <Status loading={notes.loading} error={notes.error} />;
  if (!notes.data.length) return <Empty title={t('noNotes')}><span>{t('noNotesHint')}</span><Link className="btn primary" to="/notes/new">{t('newNote')}</Link></Empty>;
  return (
    <div className="collection-page" data-view={display.view}>
      <div className="nt-bar">
        <div className="nt-chips" role="group" aria-label={t('subject')}>
          <button type="button" aria-pressed={!subject} onClick={() => set('subject', '')}>{t('eAll')} · <bdi>{notes.data.length}</bdi></button>
          {used.map((s) => <button key={s.id} type="button" aria-pressed={subject === s.id} onClick={() => set('subject', subject === s.id ? '' : s.id)}>{subjects.label(s)} <bdi>{count(s.id)}</bdi></button>)}
          {notes.data.some((n) => !n.subjectId) && <button type="button" aria-pressed={subject === 'general'} onClick={() => set('subject', subject === 'general' ? '' : 'general')}>{t('general')} <bdi>{notes.data.filter((n) => !n.subjectId).length}</bdi></button>}
        </div>
        <CompactSearch label={t('searchNotes')} value={text} onChange={setText} />
        <ViewPicker {...display} />
        <Link to="/notes/new" className="btn primary nt-new">{t('newNote')}<Plus size={20} aria-hidden /></Link>
      </div>
      {tags.length > 0 && <div className="nt-chips nt-tags" role="group" aria-label={t('tag')}>
        {tags.map((x) => <button key={x} type="button" aria-pressed={tag === x} onClick={() => set('tag', tag === x ? '' : x)}>#{x}</button>)}
      </div>}
      <p className="sr" role="status">{t('found')}: {found.length}</p>
      {!found.length ? <Empty title={t('noMatches')} /> : (
        <ul className="nt-grid">
          {found.map((n) => (
            <li key={n.id}>
              <Link to={`/notes/${n.id}`} className={`nt-card tone-${subjects.tone(n.subjectId)}`}>
                <span className="nt-ico" aria-hidden="true"><NotebookPen size={22} /></span>
                <span className="nt-chip">{subjects.nameOf(n.subjectId)}</span>
                <strong dir="auto">{n.title || t('untitled')}</strong>
                <p dir="auto">{preview(n.body) || (n.images.length ? t('imagesOnly') : '')}</p>
                <time dateTime={new Date(n.updatedAt).toISOString()}>{when(n.updatedAt)}</time>
              </Link>
            </li>
          ))}
          <li><Link to="/notes/new" className="nt-card nt-start"><Plus size={34} aria-hidden /><span>{t('eStartNote')}</span></Link></li>
        </ul>
      )}
    </div>
  );
}

export default function NotesPage() {
  const { t } = usePrefs();
  return (
    <>
      <PageHead title={t('notes')}><p>{t('eNotesSub')}</p></PageHead>
      <NeedsRules><List /><Link to="/notes/new" className="btn primary fab nt-fab"><Plus size={20} aria-hidden />{t('newNote')}</Link></NeedsRules>
    </>
  );
}
