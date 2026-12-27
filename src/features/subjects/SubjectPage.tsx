import AskAiButton from '../ai/AskAi';
import { terms } from './terms';
import { Avatar } from '../../ui/kit';
import { joinContext } from '../../lib/ai';
import { Check, ClipboardList, FileText, NIcon, NotebookPen, Pencil, Play, Plus, Search, Trash2 } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import type { Item, Progress, Quiz, Subject } from '../../data/types';
import { formatShort } from '../../lib/dates';
import { collectFiles } from '../../lib/files';
import { byLecture, groupItems, partsOf } from '../../lib/lectures';
import { normalize } from '../../lib/search';
import { itemKind } from '../../lib/video';
import { lecturePercent } from '../../lib/watch';
import { useFeedback } from '../../ui/feedback';
import { BackLink, Empty, Status } from '../../ui/kit';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import FileRow from '../files/FileRow';
import { useNotes } from '../notes/useNotes';
import QuizForm from '../quizzes/QuizForm';
import TaskForm from '../tasks/TaskForm';
import { useTaskList } from '../tasks/useTaskList';
import { useSubjects } from '../useSubjects';
import ItemForm from './ItemForm';
import { KindIcon } from './KindIcon';
import SubjectForm from './SubjectForm';
import SubjectOverview from './SubjectOverview';
import { useWatchList } from './useWatchList';
import { useQuizzes } from '../quizzes/useQuizzes';

const tabs = ['lectures', 'files', 'quizzes', 'tasks', 'notes', 'overview'] as const;
type Tab = (typeof tabs)[number];
const fileCategories = ['sheets', 'exams', 'resources'] as const;
const tabKeys = { overview: 'overview', lectures: 'lectures', files: 'filesShort', quizzes: 'quizzes', tasks: 'tasks', notes: 'notes' } as const;

export default function SubjectPage() {
  const { subjectId = '' } = useParams();
  const subject = useDoc<Subject>(`subjects/${subjectId}`);
  const { t } = usePrefs();
  if (subject.loading || !subject.data) {
    return <><BackLink to="/subjects" />{subject.loading ? <Status loading /> : <Empty page title={t('notFound')} />}</>;
  }
  return <SubjectView key={subjectId} subject={{ ...subject.data, id: subjectId }} />;
}

function SubjectView({ subject }: { subject: Subject }) {
  const store = useStore();
  const navigate = useNavigate();
  const { user, isAdmin, can, rules3 } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const editor = can('content', subject.id);
  const log = useLog();
  const { label } = useSubjects();
  const items = useCollection<Item>('items', { where: ['subjectId', '==', subject.id] });
  const progress = useCollection<Progress>(`users/${user.uid}/progress`);
  const quizzes = useQuizzes();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  // روابط الأقسام القديمة (شيتات، امتحانات، مراجع) تفتح تبويب الملفات مصفى.
  const oldCategory = fileCategories.find((c) => c === asked);
  const tab: Tab = oldCategory ? 'files' : tabs.find((x) => x === asked) ?? 'lectures';
  const kind = oldCategory ?? fileCategories.find((c) => c === params.get('kind'));
  const [form, setForm] = useState<'item' | 'subject' | 'quiz' | 'task' | null>(null);
  const [search, setSearch] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { bar.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [tab]);

  const studied = new Set(progress.data.map((p) => p.id));
  const lectures = items.data.filter((i) => i.category === 'lectures').sort(byLecture);
  const watched = useWatchList(subject.id, lectures.map((i) => i.id));
  const groups = groupItems(lectures, subject.lecturers);
  // «التالية» هي أول محاضرة لم تُذاكر بترتيب العرض.
  const next = progress.loading ? undefined : groups.flatMap((g) => g.items).find((i) => !studied.has(i.id));
  const subjectQuizzes = quizzes.data.filter((q) => q.subjectId === subject.id).sort((a, b) => b.createdAt - a.createdAt);
  const words = normalize(search ?? '').split(' ').filter(Boolean);
  const found = words.length ? items.data.filter((i) => { const text = normalize(`${i.title} ${i.group} ${i.description ?? ''} ${(i.files ?? []).map((f) => f.name).join(' ')}`); return words.every((w) => text.includes(w)); }).sort(byLecture) : [];
  const others = items.data.filter((i) => i.category !== 'lectures' && (!kind || i.category === kind)).sort((a, b) => a.createdAt - b.createdAt);
  const attachments = collectFiles({ items: lectures }).filter((f) => f.source === 'attachment');
  const back = `/subjects?year=${subject.year}&term=${subject.term}`;
  const itemPath = (id: string) => `/subjects/${subject.id}/items/${id}`;
  const open = (value: Tab) => setParams({ tab: value }, { replace: true });

  const remove = async () => {
    if (!(await confirm('confirmSubject'))) return;
    const ok = await run(async () => {
      for (const i of items.data) await store.remove(`items/${i.id}`);
      await store.remove(`subjects/${subject.id}`);
    }, 'deleted');
    if (ok) { log('subject.delete', label(subject)); navigate(back); }
  };

  const row = (i: Item, withCategory = false) => {
    const type = itemKind(i.url);
    const parts = partsOf(i);
    const seen = lecturePercent(parts.map((p) => p.id), watched[i.id]);
    return (
      <li key={i.id}>
        <Link to={itemPath(i.id)} className="row link g1-lnk">
          <span className={i === next ? 'tile solid' : 'tile'}>{i.number ? <bdi className="lecture-number">{i.number}</bdi> : <KindIcon kind={type} />}</span>
          <span className="row-main">
            <strong dir="auto">{i.title}</strong>
            <span className="meta">
              {i === next ? <span className="item-sub next">{t('next')}</span> : <span>{t(`kind_${type}`)}</span>}
              {parts.length > 1 && <span>{t('partsCount')}: <bdi>{parts.length}</bdi></span>}
              {seen > 0 && <span>{t('watched')} <bdi>{seen}%</bdi></span>}
              {withCategory && <span>{t(i.category)}</span>}
            </span>
          </span>
          {studied.has(i.id) && <span className="studied-mark" role="img" aria-label={t('studied')}><Check size={22} strokeWidth={2.5} aria-hidden /></span>}
        </Link>
      </li>
    );
  };
  // سجل المحاضرات: الرقم تسلسلي بترتيب العرض (لا يقفز)، والحالة من المذاكرة والمشاهدة
  const ledgerRow = (i: Item) => {
    const parts = partsOf(i);
    const seen = lecturePercent(parts.map((p) => p.id), watched[i.id]);
    const dur = Object.values(watched[i.id]?.parts ?? {}).reduce((n, p) => n + p.dur, 0);
    const done = studied.has(i.id);
    const live = !done && seen > 0;
    const mins = Math.round(dur / 60);
    return (
      <li key={i.id} className="row g1-lec">
        <Link to={itemPath(i.id)} className="g1-lec-link">
          <b className="g1-no mono" aria-hidden="true">{String(lectures.indexOf(i) + 1).padStart(2, '0')}</b>
          <span className="row-main">
            <span className="row-title" dir="auto">{i.title}</span>
            <span className="row-sub">{t(`kind_${itemKind(i.url)}`)}{mins > 0 && <> · <bdi>{mins}</bdi> {t('rcMinutes')}</>}{parts.length > 1 && <> · {t('partsCount')} <bdi>{parts.length}</bdi></>}{live && <> · {t('watched')} <bdi>{seen}%</bdi></>}</span>
          </span>
          {done ? <span className="tag green row-end">{t('g1Watched')}</span> : live ? <span className="tag blue row-end">{t('rcWatching')}</span> : <span className="tag blue row-end">{i === next ? t('next') : t('g1New')}</span>}
        </Link>
      </li>
    );
  };
  const addItem = editor && <button className="btn dashed block" onClick={() => setForm('item')}><Plus size={18} aria-hidden />{t('addItem')}</button>;
  const doneLectures = lectures.filter((i) => studied.has(i.id)).length;
  const ratio = lectures.length ? doneLectures / lectures.length : 0;
  const quiz = subjectQuizzes.find((q) => q.published);
  
  return (
    <div className="g1-page g1-subject">
      <header className="page-head">
        <div>
          <p className="crumbs"><Link to={back}>{t('aNavSubjects')}</Link> / {t('g1SubjectDetails')}</p>
          <h1 dir="auto">{label(subject)}</h1>
          <p className="sub">{subject.nameEn && label(subject) !== subject.nameEn ? <bdi>{subject.nameEn}</bdi> : null}{subject.nameEn && label(subject) !== subject.nameEn ? ' · ' : ''}{t(terms.find(([v]) => v === subject.term)?.[1] ?? 'term1')}</p>
        </div>
        <div className="tools">
          <button className="g1-icobtn" aria-label={t('searchSubject')} aria-pressed={search !== null} onClick={() => setSearch(search === null ? '' : null)}><Search size={18} aria-hidden /></button>
          {editor && <button className="g1-icobtn" aria-label={t('editSubject')} onClick={() => setForm('subject')}><Pencil size={18} aria-hidden /></button>}
          {isAdmin && <button className="g1-icobtn danger" aria-label={t('delete')} onClick={remove} disabled={items.loading}><Trash2 size={18} aria-hidden /></button>}
        </div>
      </header>
      <div className="g1-bar">
        {search === null ? (
          <nav className="tabs g1-tabs" aria-label={t('section')} ref={bar}>
            {tabs.map((x) => (
              <button key={x} className={tab === x ? 'is-active' : ''} aria-current={tab === x ? 'page' : undefined} onClick={() => open(x)}>{t(tabKeys[x])}</button>
            ))}
            {rules3 && <Link to={`/chat/${subject.id}`} className="g1-tablink">{t('g1Discuss')}</Link>}
          </nav>
        ) : (
          <label className="search g1-search"><Search size={18} aria-hidden />
            <input type="search" autoFocus aria-label={t('searchSubject')} placeholder={t('searchSubject')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
        )}
      </div>
      <div className="g1-split g1-subj">
      <div className="g1-main-col">
      <section className="card g1-panel">
      <Status loading={items.loading} error={items.error} />

      {search !== null && !items.loading && words.length > 0 && (found.length ? <ul className="list">{found.map((i) => row(i, true))}</ul> : <Empty title={t('noMatches')} />)}

      {search === null && !items.loading && !items.error && <>
        {tab === 'overview' && <SubjectOverview subject={subject} lectures={lectures} studied={studied} watched={watched} next={next} quizzes={subjectQuizzes} />}

        {tab === 'lectures' && <>
          <div className="card-head"><h2><NIcon name="book" size={20} className="ico" aria-hidden />{t('g1CourseLectures')}</h2></div>
          {subject.description && <p className="muted g1-desc" dir="auto">{subject.description}</p>}
          {!lectures.length && <Empty title={t('noItems')} />}
          {groups.map((g) => (
            <section key={g.key} className="g1-group">
              {g.title && <h3 dir="auto">{g.title}</h3>}
              <ol className="list g1-ledger">{g.items.map((i) => ledgerRow(i))}</ol>
            </section>
          ))}
          {addItem}
        </>}

        {tab === 'files' && <>
          <div className="segmented g1-seg" role="group" aria-label={t('section')}>
            {(['', ...fileCategories] as const).map((c) => <button key={c || 'all'} type="button" aria-pressed={(kind ?? '') === c} onClick={() => setParams(c ? { tab: 'files', kind: c } : { tab: 'files' }, { replace: true })}>{t(c === '' ? 'allNotices' : c === 'exams' ? 'examsShort' : c)}</button>)}
          </div>
          {!others.length && (kind || !attachments.length) && <Empty title={t('noItems')} />}
          {groupItems(others).map((g) => (
            <section key={g.key} className="g1-group">
              {g.title && <h3 dir="auto">{g.title}</h3>}
              <ul className="list">{g.items.map((i) => row(i, !kind))}</ul>
            </section>
          ))}
          {!kind && attachments.length > 0 && <section className="g1-group"><h3>{t('lectureFiles')}</h3><ul className="list">{attachments.map((f) => <FileRow key={f.id} file={f} />)}</ul></section>}
          {addItem}
          <Link className="btn block" to={`/files?subject=${subject.id}`}><FileText size={18} aria-hidden />{t('openLibrary')}</Link>
        </>}

        {tab === 'quizzes' && <QuizList quizzes={subjectQuizzes} loading={quizzes.loading} onAdd={can('quizzes', subject.id) ? () => setForm('quiz') : undefined} />}
        {tab === 'tasks' && <TaskTab subjectId={subject.id} onAdd={() => setForm('task')} />}
        {tab === 'notes' && <NeedsRules><NoteTab subjectId={subject.id} /></NeedsRules>}
      </>}
      </section>
      <div className="g1-ask"><AskAiButton small={false} label={t('aiAsk')} about={label(subject)} suggestions={['aiSubjectPlan', 'aiQuizMe', 'aiExplain']} context={joinContext([`مادة: ${label(subject)}`, `عدد العناصر: ${items.data.length}`, ...items.data.slice(0, 40).map((i) => `- ${i.title}${studied.has(i.id) ? ' (تمت مذاكرتها)' : ''}`)])} /></div>
      </div>
      <aside className="g1-side-col">
        <section className="card">
          <div className="card-head"><h2><NIcon name="chart-bar" size={20} className="ico" aria-hidden />{t('g1YourProgress')}</h2></div>
          <p className="g1-big mono" dir="ltr">{Math.round(ratio * 100)}%</p>
          <div className="progress" role="meter" aria-label={t('progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}><i style={{ inlineSize: `${ratio * 100}%` }} /></div>
          <p className="g1-prog-note"><bdi>{doneLectures}</bdi> {t('of')} <bdi>{lectures.length}</bdi> {t('rcLectures')}</p>
          {next && <Link to={itemPath(next.id)} className="btn primary g1-end"><Play size={16} aria-hidden />{t('rcContinue')}</Link>}
        </section>
        {quiz && (
          <section className="card">
            <div className="card-head"><h2><NIcon name="file-text" size={20} className="ico" aria-hidden />{t('g1NextQuiz')}</h2></div>
            <p className="g1-qtitle" dir="auto">{quiz.title}</p>
            <p className="muted g1-qmeta">{formatShort(quiz.createdAt, lang)}{quiz.duration ? <> · <bdi>{quiz.duration}</bdi> {t('rcMinutes')}</> : null}</p>
            <Link to={`/quizzes/${quiz.id}`} className="btn g1-end"><Play size={16} aria-hidden />{t('rcTakeQuiz')}</Link>
          </section>
        )}
        {!!subject.lecturers?.length && (
          <section className="card">
            <div className="card-head"><h2><NIcon name="users" size={20} className="ico" aria-hidden />{t('rcStaff')}</h2></div>
            <ul className="list">{subject.lecturers.map((l) => (
              <li key={l.id} className="row"><Avatar name={l.name} url={l.photo} /><span className="row-main"><span className="row-title" dir="auto">{l.name}</span>{l.bio && <span className="row-sub" dir="auto">{l.bio}</span>}</span>
                {rules3 && <Link to={`/chat/${subject.id}`} className="text-btn row-end"><NIcon name="message" size={16} aria-hidden />{t('g1Message')}</Link>}</li>
            ))}</ul>
          </section>
        )}
      </aside>
      </div>

      {form === 'item' && <ItemForm subjectId={subject.id} category={tab === 'lectures' ? 'lectures' : kind ?? 'sheets'} onClose={() => setForm(null)} />}
      {form === 'subject' && <SubjectForm subject={subject} year={subject.year} term={subject.term} order={subject.order} onClose={() => setForm(null)} />}
      {form === 'quiz' && <QuizForm subjectId={subject.id} onClose={() => setForm(null)} />}
      {form === 'task' && <TaskForm subjectId={subject.id} onClose={() => setForm(null)} />}
    </div>
  );
}

function QuizList({ quizzes, loading, onAdd }: { quizzes: Quiz[]; loading: boolean; onAdd?(): void }) {
  const { t, lang } = usePrefs();
  if (loading) return <Status loading />;
  return (
    <>
      {!quizzes.length && <Empty title={t('noQuizzes')} />}
      {quizzes.length > 0 && <ul className="list">{quizzes.map((q) => (
        <li key={q.id}><Link to={`/quizzes/${q.id}`} className="row link"><span className="tile">{q.kind === 'pdf' ? <FileText size={22} aria-hidden /> : <ClipboardList size={22} aria-hidden />}</span>
          <span className="row-main"><strong dir="auto">{q.title}</strong><span className="meta"><span>{formatShort(q.createdAt, lang)}</span>{!q.published && <span className="tag">{t('draft')}</span>}</span></span></Link></li>
      ))}</ul>}
      {onAdd && <button className="btn dashed block" onClick={onAdd}><Plus size={18} aria-hidden />{t('newQuiz')}</button>}
    </>
  );
}

function TaskTab({ subjectId, onAdd }: { subjectId: string; onAdd(): void }) {
  const { can, rules2 } = useSession();
  const { t } = usePrefs();
  const { ready, waiting, rows, mine } = useTaskList();
  if (waiting) return <Status loading />;
  const list = ready.filter((x) => x.subjectId === subjectId);
  const open = list.filter((x) => !x.cancelled && !['done', 'declined'].includes(mine(x.id) ?? ''));
  const closed = list.filter((x) => !open.includes(x));
  return (
    <>
      {!list.length && <Empty title={t('noSubjectTasks')} />}
      {open.length > 0 && rows(open, () => ({ date: true }))}
      {closed.length > 0 && <section className="group"><h2>{t('finished')}</h2>{rows(closed, () => ({ date: true }))}</section>}
      {(can('tasks', subjectId) || rules2) && <button className="btn dashed block" onClick={onAdd}><Plus size={18} aria-hidden />{t(can('tasks', subjectId) ? 'newTask' : 'personalTask')}</button>}
      <p className="muted">{t('olderTasksHidden')}</p>
    </>
  );
}

function NoteTab({ subjectId }: { subjectId: string }) {
  const { t, lang } = usePrefs();
  const notes = useNotes();
  if (notes.loading || notes.error) return <Status loading={notes.loading} error={notes.error} />;
  const list = notes.data.filter((n) => n.subjectId === subjectId).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <>
      {!list.length && <Empty title={t('noSubjectNotes')} />}
      {list.length > 0 && <ul className="list">{list.map((n) => (
        <li key={n.id}><Link to={`/notes/${n.id}`} className="row link"><span className="tile"><NotebookPen size={20} aria-hidden /></span><span className="row-main"><strong dir="auto">{n.title || t('untitled')}</strong><span className="meta">{formatShort(n.updatedAt, lang)}</span></span></Link></li>
      ))}</ul>}
      <Link className="btn dashed block" to={`/notes/new?subject=${subjectId}`}><Plus size={18} aria-hidden />{t('newNote')}</Link>
    </>
  );
}
