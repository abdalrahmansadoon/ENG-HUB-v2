import { NIcon, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Task } from '../../data/types';
import { today } from '../../lib/dates';
import { bucketOf, byUrgency } from '../../lib/tasks';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { taskPath } from './actions';
import TaskForm from './TaskForm';
import TaskRow, { stateGroup, useTaskMeta } from './TaskRow';
import { useTaskList } from './useTaskList';
import ViewToggle, { type ViewMode } from './ViewToggle';

type Pill = 'all' | 'today' | 'next' | 'late' | 'done' | 'personal';
const pills: readonly [Pill, 'bPillAll' | 'bPillToday' | 'g1Coming' | 'g1Late' | 'g1DonePill' | 'bPillPersonal'][] = [
  ['all', 'bPillAll'], ['today', 'bPillToday'], ['next', 'g1Coming'], ['late', 'g1Late'], ['done', 'g1DonePill'], ['personal', 'bPillPersonal'],
];

export default function TasksPage() {
  const { isAdmin, can, rules2, rulesOld } = useSession();
  const { t } = usePrefs();
  const list = useTaskList();
  const { tasks } = list;
  const [adding, setAdding] = useState(false);
  const canAdd = can('tasks') || rules2;
  const empty = !tasks.loading && !tasks.error && !tasks.data.length;

  return (
    <div className="g1-page">
      <PageHead title={t('tasks')} sub={t('g1TasksSub')}>
        {canAdd && <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('g1AddTask')}</button>}
      </PageHead>
      {isAdmin && rulesOld && <p className="notice">{t('rulesNotice')}</p>}
      <Status loading={list.waiting && !empty} error={tasks.error} />
      {empty ? <div className="card"><Empty title={t('noTasks')}><span>{t(can('tasks') ? 'noTasksAdmin' : 'noTasksStudent')}</span></Empty></div>
        : !tasks.error && !list.waiting && <Board list={list} />}
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </div>
  );
}

type List = ReturnType<typeof useTaskList>;

/** المهام بعرض صفوف أو مصفوفة (منتظرة / متأخرة / منجزة)، مع تصفية بالحالة وبالمقرر. */
function Board({ list }: { list: List }) {
  const { user, isAdmin, can } = useSession();
  const { t } = usePrefs();
  const subjects = useSubjects();
  const [params, setParams] = useSearchParams();
  const pill = (pills.some(([p]) => p === params.get('f')) ? params.get('f') : 'all') as Pill;
  const subject = params.get('subject') ?? '';
  const view: ViewMode = params.get('view') === 'grid' ? 'grid' : 'rows';
  const set = (key: string, value: string, off: string) => {
    const next = new URLSearchParams(params);
    if (value === off) next.delete(key); else next.set(key, value);
    setParams(next, { replace: true });
  };
  const { ready, mine, byTask, response } = list;
  const now = today();
  const bucket = (x: Task) => bucketOf(x, mine(x.id), now);
  const gone = (x: Task) => x.cancelled || mine(x.id) === 'declined';
  const mineOnly = (x: Task) => x.audience.includes('all') || x.audience.includes(user.uid);
  const scoped = ready.filter((x) => !subject || x.subjectId === (subject === 'general' ? '' : subject));
  const open = scoped.filter((x) => bucket(x) !== 'closed' && (isAdmin || mineOnly(x)));
  const sets: Record<Pill, Task[]> = {
    all: [...open, ...scoped.filter((x) => mine(x.id) === 'done' && (isAdmin || mineOnly(x)))],
    today: scoped.filter((x) => x.dueDate === now && !gone(x) && (isAdmin || mineOnly(x))),
    next: open.filter((x) => bucket(x) === 'next'),
    late: open.filter((x) => bucket(x) === 'late'),
    done: scoped.filter((x) => mine(x.id) === 'done'),
    personal: scoped.filter((x) => x.personal),
  };
  const shown = [...sets[pill]].sort(byUrgency);
  // ما ينتظر قرار المشرف من تسليمات الأعضاء.
  const toReview = pill === 'all' ? ready.filter((x) => x.review && !x.personal && can('tasks', x.subjectId))
    .map((task) => ({ task, count: (byTask[task.id] ?? []).filter((r) => r.status === 'submitted' && (isAdmin || r.id !== user.uid)).length })).filter((x) => x.count > 0) : [];
  const withTasks = subjects.data.filter((s) => ready.some((x) => x.subjectId === s.id));

  return (
    <>
      <div className="g1-bar">
        <div className="tabs g1-tabs" role="group" aria-label={t('bPillsLabel')}>
          {pills.map(([p, k]) => <button key={p} type="button" aria-pressed={pill === p} className={pill === p ? 'is-active' : ''} onClick={() => set('f', p, 'all')}>{t(k)}</button>)}
        </div>
        <ViewToggle value={view} onChange={(v) => set('view', v, 'rows')} />
      </div>
      <label className={subject ? 'g1-filter is-on' : 'g1-filter'}>
        <NIcon name="filter" size={18} aria-hidden />
        <select aria-label={t('bFilterSubject')} value={subject} onChange={(e) => set('subject', e.target.value, '')}>
          <option value="">{t('g1AllSubjects')}</option>
          <option value="general">{t('general')}</option>
          {withTasks.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </select>
      </label>
      {toReview.length > 0 && <section className="card g1-review">
        <div className="card-head"><h2><NIcon name="checklist" size={20} className="ico" aria-hidden />{t('toReview')} <bdi>{toReview.length}</bdi></h2></div>
        <ul className="list">{toReview.map(({ task, count }) => (
          <li key={task.id} className="row"><Link to={taskPath(task)} className="row-main"><span className="row-title">{task.title}</span><span className="row-sub">{t('awaitingCount')}: <bdi>{count}</bdi></span></Link></li>
        ))}</ul>
      </section>}
      {!shown.length ? <div className="card"><Empty title={t(pill === 'all' && !subject ? 'bNothingOpen' : 'noMatches')} /></div>
        : view === 'rows' ? (
          <section className="card g1-listcard">
            <div className="card-head"><h2><NIcon name="clipboard" size={20} className="ico" aria-hidden />{t('g1TaskList')}</h2></div>
            <ul className="list g1-tlist">{shown.map((x) => (
              <TaskRow key={x.id} task={x} mine={response(x.id)} subject={subjects.nameOf(x.subjectId)} tone={subjects.tone(x.subjectId)} doneBy={0} />
            ))}</ul>
          </section>
        ) : <Matrix tasks={shown} response={response} nameOf={subjects.nameOf} />}
    </>
  );
}

function Matrix({ tasks, response, nameOf }: { tasks: Task[]; response: List['response']; nameOf(id: string): string }) {
  const { t } = usePrefs();
  const cols: { key: 'wait' | 'late' | 'done'; label: string; cls: string }[] = [
    { key: 'wait', label: t('g1Waiting'), cls: 'amber' }, { key: 'late', label: t('late'), cls: 'red' }, { key: 'done', label: t('g1Done'), cls: 'green' },
  ];
  return (
    <div className="g1-matrix">
      {cols.map((c) => <MatrixCol key={c.key} col={c} tasks={tasks} response={response} nameOf={nameOf} />)}
    </div>
  );
}

function MatrixCol({ col, tasks, response, nameOf }: { col: { key: 'wait' | 'late' | 'done'; label: string; cls: string }; tasks: Task[]; response: List['response']; nameOf(id: string): string }) {
  const items = tasks.filter((x) => stateGroup(x, response(x.id)) === col.key);
  if (!items.length) return null;
  return (
    <section className="g1-col" aria-label={col.label}>
      <header><span className={`tag ${col.cls}`}>{col.label}</span><bdi className="g1-count">{items.length}</bdi></header>
      {items.map((x) => <MatrixCard key={x.id} task={x} mine={response(x.id)} subject={nameOf(x.subjectId)} />)}
    </section>
  );
}

function MatrixCard({ task, mine, subject }: { task: Task; mine: ReturnType<List['response']>; subject: string }) {
  const { tag, due } = useTaskMeta(task, mine);
  return (
    <Link to={taskPath(task)} className="g1-mcard">
      <span className="g1-mtop"><span className={`tag ${tag.cls}`}>{tag.text}</span><NIcon name="clipboard" size={16} aria-hidden /></span>
      <strong dir="auto">{task.title}</strong>
      <span className="g1-msub"><bdi>{subject}</bdi></span>
      <span className="g1-mdue"><NIcon name="clock" size={14} aria-hidden />{due}</span>
    </Link>
  );
}
