import { NIcon } from '../../ui/brandIcons';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Item } from '../../data/types';
import { collectFiles, libraryTypes } from '../../lib/files';
import { normalize } from '../../lib/search';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ItemForm from '../subjects/ItemForm';
import { terms, years } from '../subjects/terms';
import ViewToggle, { type ViewMode } from '../tasks/ViewToggle';
import { useTasks } from '../tasks/useTasks';
import { useSubjects } from '../useSubjects';
import FileRow, { fileCategory, fileTypeKeys, type FileCategory } from './FileRow';
import { useQuizzes } from '../quizzes/useQuizzes';
import type { Key } from '../../lib/i18n';

const PAGE = 40;
const cats: readonly (readonly [FileCategory | '', Key])[] = [
  ['', 'rcAllFiles'], ['lectures', 'lectures'], ['sheets', 'sheets'], ['exams', 'examsShort'], ['resources', 'resources'], ['tasks', 'tasks'], ['quizzes', 'quizzes'],
];

/** مكتبة الملفات: تجمع ملفات المواد والمحاضرات والاختبارات والمهام في مكان واحد. */
export default function FilesPage() {
  const { can } = useSession();
  const { t } = usePrefs();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const quizzes = useQuizzes();
  const tasks = useTasks();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(PAGE);
  const [panel, setPanel] = useState<'' | 'search' | 'filter'>('');
  const [adding, setAdding] = useState(false);
  const subjectId = params.get('subject') ?? '';
  const type = libraryTypes.find((x) => x === params.get('type')) ?? '';
  const term = params.get('term') ?? '';
  const view: ViewMode = params.get('view') === 'grid' ? 'grid' : 'rows';
  const cat = cats.find(([c]) => c === params.get('cat'))?.[0] ?? '';
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setCount(PAGE); setParams(next, { replace: true });
  };

  const all = useMemo(() => collectFiles({ items: items.data, quizzes: quizzes.data, tasks: tasks.data }), [items.data, quizzes.data, tasks.data]);
  const loading = items.loading || quizzes.loading || tasks.loading || subjects.loading;
  const error = items.error ?? quizzes.error ?? tasks.error ?? subjects.error;
  const termOf = (id: string) => { const s = subjects.data.find((x) => x.id === id); return s ? `${s.year}:${s.term}` : ''; };
  const usedTerms = [...new Set(subjects.data.map((s) => `${s.year}:${s.term}`))].sort();
  const termLabel = (value: string) => {
    const [y, n] = value.split(':');
    return `${t(years.find(([v]) => v === y)?.[1] ?? 'yearPrep')}، ${t(terms.find(([v]) => v === n)?.[1] ?? 'term1')}`;
  };
  const words = normalize(query).split(' ').filter(Boolean);
  const shown = all.filter((f) => {
    if (subjectId && f.subjectId !== subjectId) return false;
    if (term && termOf(f.subjectId) !== term) return false;
    if (type && f.type !== type) return false;
    if (cat && fileCategory(f) !== cat) return false;
    if (!words.length) return true;
    const text = normalize(`${f.name} ${f.from} ${subjects.nameOf(f.subjectId)} ${f.item?.group ?? ''}`);
    return words.every((w) => text.includes(w));
  });
  const pick = subjects.data.find((s) => s.id === subjectId);
  const filtered = Boolean(subjectId || type || term);

  return (
    <div className="g1-page">
      <PageHead title={pick ? subjects.label(pick) : t('rcFilesTitle')} crumb={t('rcFilesTitle')} sub={t('g1FilesSub')}>
        {can('content') && subjects.data.length > 0 && <button type="button" className="btn primary" onClick={() => setAdding(true)}><NIcon name="upload" size={18} aria-hidden />{t('g1UploadFile')}</button>}
      </PageHead>
      <div className="g1-bar">
        <div className="tabs g1-tabs" role="group" aria-label={t('fileKind')}>
          {cats.map(([c, k]) => <button key={c || 'all'} type="button" aria-pressed={cat === c} className={cat === c ? 'is-active' : ''} onClick={() => set('cat', c)}>{t(k)}</button>)}
        </div>
        <div className="g1-bar-end">
          <button type="button" className="g1-icobtn" aria-pressed={panel === 'filter' || filtered} aria-label={t('g1Filter')} onClick={() => setPanel(panel === 'filter' ? '' : 'filter')}><NIcon name="filter" size={18} aria-hidden /></button>
          <button type="button" className="g1-icobtn" aria-pressed={panel === 'search' || Boolean(query)} aria-label={t('searchFiles')} onClick={() => setPanel(panel === 'search' ? '' : 'search')}><NIcon name="search" size={18} aria-hidden /></button>
          <ViewToggle value={view} onChange={(v) => set('view', v === 'grid' ? 'grid' : '')} />
        </div>
      </div>
      {panel === 'search' && <label className="search g1-search"><NIcon name="search" size={18} aria-hidden />
        <input type="search" autoFocus aria-label={t('searchFiles')} placeholder={t('searchFiles')} value={query} onChange={(e) => { setQuery(e.target.value); setCount(PAGE); }} />
      </label>}
      {panel === 'filter' && <div className="g1-filters">
        <label className="field"><span>{t('subject')}</span>
          <select value={subjectId} onChange={(e) => set('subject', e.target.value)}>
            <option value="">{t('allSubjects')}</option>
            {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
          </select></label>
        <label className="field"><span>{t('fileKind')}</span>
          <select value={type} onChange={(e) => set('type', e.target.value)}>
            <option value="">{t('rcAllFiles')}</option>
            {libraryTypes.map((x) => <option key={x} value={x}>{t(fileTypeKeys[x])}</option>)}
          </select></label>
        {usedTerms.length > 1 && <label className="field"><span>{t('studyTerm')}</span>
          <select value={term} onChange={(e) => set('term', e.target.value)}>
            <option value="">{t('allTerms')}</option>
            {usedTerms.map((x) => <option key={x} value={x}>{termLabel(x)}</option>)}
          </select></label>}
      </div>}
      <Status loading={loading} error={error} />
      {!loading && !error && <>
        <p className="sr" role="status">{t('fileCount')}: {shown.length}</p>
        {!shown.length && <div className="card"><Empty title={t(all.length ? 'noMatches' : 'noFiles')}>{!all.length && <span>{t(can('content') ? 'noFilesAdmin' : 'noFilesStudent')}</span>}</Empty></div>}
        {shown.length > 0 && <ul className={view === 'grid' ? 'g1-files-list is-grid' : 'g1-files-list'}>{shown.slice(0, count).map((f) => <FileRow key={f.id} file={f} subject={subjects.nameOf(f.subjectId)} tone={subjects.tone(f.subjectId)} />)}</ul>}
        {shown.length > count && <button type="button" className="btn block" onClick={() => setCount(count + PAGE)}>{t('showMore')}</button>}
        <p className="g1-info"><NIcon name="info" size={18} aria-hidden />{t('videosNotFiles')}</p>
      </>}
      {adding && <ItemForm subjectId={subjectId || subjects.data[0].id} category="sheets" onClose={() => setAdding(false)} />}
    </div>
  );
}
