import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Item, Quiz } from '../../data/types';
import { collectFiles, fileTypes } from '../../lib/files';
import { normalize } from '../../lib/search';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { terms, years } from '../subjects/terms';
import { useTasks } from '../tasks/useTasks';
import { useSubjects } from '../useSubjects';
import FileRow, { fileTypeKeys } from './FileRow';

const PAGE = 40;

/** مكتبة الملفات: تجمع ملفات المواد والمحاضرات والاختبارات والمهام في مكان واحد. */
export default function FilesPage() {
  const { isAdmin } = useSession();
  const { t } = usePrefs();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const quizzes = useCollection<Quiz>('quizzes', isAdmin ? {} : { where: ['published', '==', true] });
  const tasks = useTasks();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(PAGE);
  const subjectId = params.get('subject') ?? '';
  const type = fileTypes.find((x) => x === params.get('type')) ?? '';
  const term = params.get('term') ?? '';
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
    if (!words.length) return true;
    const text = normalize(`${f.name} ${f.from} ${subjects.nameOf(f.subjectId)} ${f.item?.group ?? ''}`);
    return words.every((w) => text.includes(w));
  });

  return (
    <>
      <PageHead title={t('files')} />
      <label className="search">
        <Search size={20} aria-hidden />
        <input type="search" aria-label={t('searchFiles')} placeholder={t('searchFiles')} value={query} onChange={(e) => { setQuery(e.target.value); setCount(PAGE); }} />
      </label>
      <div className="filters">
        <select aria-label={t('subject')} value={subjectId} onChange={(e) => set('subject', e.target.value)}>
          <option value="">{t('allSubjects')}</option>
          {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </select>
        <select aria-label={t('fileKind')} value={type} onChange={(e) => set('type', e.target.value)}>
          <option value="">{t('allKinds')}</option>
          {fileTypes.map((x) => <option key={x} value={x}>{t(fileTypeKeys[x])}</option>)}
        </select>
        {usedTerms.length > 1 && <select aria-label={t('studyTerm')} value={term} onChange={(e) => set('term', e.target.value)}>
          <option value="">{t('allTerms')}</option>
          {usedTerms.map((x) => <option key={x} value={x}>{termLabel(x)}</option>)}
        </select>}
      </div>
      <Status loading={loading} error={error} />
      {!loading && !error && <>
        <p className="muted" role="status">{t('fileCount')}: <bdi>{shown.length}</bdi></p>
        {!shown.length && <Empty title={t(all.length ? 'noMatches' : 'noFiles')}>{!all.length && <span>{t(isAdmin ? 'noFilesAdmin' : 'noFilesStudent')}</span>}</Empty>}
        {shown.length > 0 && <ul className="card file-list">{shown.slice(0, count).map((f) => <FileRow key={f.id} file={f} subject={subjects.nameOf(f.subjectId)} tone={subjects.tone(f.subjectId)} />)}</ul>}
        {shown.length > count && <button type="button" className="btn block" onClick={() => setCount(count + PAGE)}>{t('showMore')}</button>}
      </>}
    </>
  );
}
