import { NIcon, Plus } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Task } from '../../data/types';
import { addDays, today, weekdayIndex } from '../../lib/dates';
import { bucketOf, byUrgency } from '../../lib/tasks';
import { Empty, PageHead, Status } from '../../ui/kit';
import { useCollectionView, ViewPicker } from '../../ui/CollectionView';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { taskPath } from './actions';
import QuickTask from './QuickTask';
import TaskForm from './TaskForm';
import { useTaskList } from './useTaskList';

type Pill = 'all' | 'today' | 'next' | 'late' | 'done' | 'personal';
const pills: readonly [Pill, 'bPillAll' | 'bPillToday' | 'upcoming' | 'late' | 'bPillDone' | 'bPillPersonal'][] = [
  ['all', 'bPillAll'], ['today', 'bPillToday'], ['next', 'upcoming'], ['late', 'late'], ['done', 'bPillDone'], ['personal', 'bPillPersonal'],
];

export default function TasksPage() {
  const { isAdmin, can, rules2, rulesOld } = useSession();
  const { t } = usePrefs();
  const list = useTaskList();
  const { tasks } = list;
  const [adding, setAdding] = useState(false);
  const canAdd = can('tasks') || rules2;

  return (
    <>
      <PageHead title={t('tasks')}><p>{t('bTasksSub')}</p></PageHead>
      {isAdmin && rulesOld && <p className="notice">{t('rulesNotice')}</p>}
      <Status loading={list.waiting} error={tasks.error} />
      {!tasks.loading && !tasks.error && !tasks.data.length ? (
        <>
          <Empty title={t('noTasks')}><span>{t(can('tasks') ? 'noTasksAdmin' : 'noTasksStudent')}</span></Empty>
          {canAdd && <button className="btn primary b-newtask" onClick={() => setAdding(true)}><Plus size={20} aria-hidden />{t('newTask')}</button>}
        </>
      ) : !tasks.error && !list.waiting && <Board list={list} canAdd={canAdd} onAdd={() => setAdding(true)} />}
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </>
  );
}

type List = ReturnType<typeof useTaskList>;

/** حارات المهام حسب الموعد، مع تصفية بالحالة وبالمقرر وعمود جانبي للتقدم والإضافة السريعة. */
function Board({ list, canAdd, onAdd }: { list: List; canAdd: boolean; onAdd(): void }) {
  const { user, isAdmin, can, rules2 } = useSession();
  const { t } = usePrefs();
  const display = useCollectionView('tasks', 'rows');
  const subjects = useSubjects();
  const [params, setParams] = useSearchParams();
  const pill = (pills.some(([p]) => p === params.get('f')) ? params.get('f') : 'all') as Pill;
  const subject = params.get('subject') ?? '';
  const set = (key: string, value: string, off: string) => {
    const next = new URLSearchParams(params);
    if (value === off) next.delete(key); else next.set(key, value);
    next.delete('view'); next.delete('status');
    setParams(next, { replace: true });
  };
  const { ready, mine, byTask } = list;
  const now = today();
  const bucket = (x: Task) => bucketOf(x, mine(x.id), now);
  const gone = (x: Task) => x.cancelled || mine(x.id) === 'declined';
  const mineOnly = (x: Task) => x.audience.includes('all') || x.audience.includes(user.uid);
  const visible = ready;
  const scoped = visible.filter((x) => !subject || x.subjectId === (subject === 'general' ? '' : subject));
  const open = scoped.filter((x) => bucket(x) !== 'closed' && (isAdmin || mineOnly(x)));
  const sets: Record<Pill, Task[]> = {
    all: open,
    today: scoped.filter((x) => x.dueDate === now && !gone(x) && (isAdmin || mineOnly(x))),
    next: open.filter((x) => bucket(x) === 'next'),
    late: open.filter((x) => bucket(x) === 'late'),
    done: scoped.filter((x) => mine(x.id) === 'done').sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
    personal: scoped.filter((x) => x.personal),
  };
  const sorted = (xs: Task[]) => [...xs].sort(byUrgency);
  const week = addDays(now, 6);
  const sections = ((): { key: string; label: string; list: Task[] }[] => {
    const cur = sets[pill];
    if (pill === 'all' || pill === 'next') {
      const parts = [
        { key: 'late', label: t('late'), list: cur.filter((x) => bucket(x) === 'late') },
        { key: 'today', label: t('bSecToday'), list: cur.filter((x) => x.dueDate === now && bucket(x) !== 'late') },
        { key: 'week', label: t('bSecWeek'), list: cur.filter((x) => x.dueDate !== now && bucket(x) !== 'late' && x.dueDate <= week) },
        { key: 'later', label: t('bSecLater'), list: cur.filter((x) => x.dueDate > week) },
      ];
      return parts.filter((p) => p.list.length).map((p) => ({ ...p, list: sorted(p.list) }));
    }
    return cur.length ? [{ key: pill, label: t(pills.find(([p]) => p === pill)![1]), list: pill === 'done' ? cur : sorted(cur) }] : [];
  })();
  // ما ينتظر قرار المشرف من تسليمات الأعضاء.
  const toReview = pill === 'all' ? ready.filter((x) => x.review && !x.personal && can('tasks', x.subjectId))
    .map((task) => ({ task, count: (byTask[task.id] ?? []).filter((r) => r.status === 'submitted' && (isAdmin || r.id !== user.uid)).length })).filter((x) => x.count > 0) : [];

  // أسبوع السبت إلى الجمعة: ما مُوعده فيه وما أنجزه العضو منه.
  const start = addDays(now, -((weekdayIndex(now) + 1) % 7));
  const inWeek = visible.filter((x) => x.dueDate >= start && x.dueDate <= addDays(start, 6) && !gone(x) && mineOnly(x));
  const doneWeek = inWeek.filter((x) => mine(x.id) === 'done').length;
  const pct = inWeek.length ? Math.round((doneWeek / inWeek.length) * 100) : 0;
  // أقرب موعدين للتسليم خلال 72 ساعة.
  const soon = open.filter((x) => x.dueDate <= addDays(now, 2) && x.dueDate >= now && mineOnly(x)).length;
  const courses = [...new Set(open.map((x) => x.subjectId))].map((id) => ({ id, n: open.filter((x) => x.subjectId === id).length })).sort((a, b) => b.n - a.n).slice(0, 6);
  const max = Math.max(1, ...courses.map((c) => c.n));
  const withTasks = subjects.data.filter((s) => visible.some((x) => x.subjectId === s.id));

  return (
    <div className="b-tasks collection-page" data-view={display.view}>
      <div className="b-bar">
        <div className="b-pills" role="group" aria-label={t('bPillsLabel')}>
          {pills.map(([p, k]) => <button key={p} type="button" aria-pressed={pill === p} onClick={() => set('f', p, 'all')}>{t(k)} · <bdi>{sets[p].length}</bdi></button>)}
        </div>
        <div className="b-bar-actions">
          <ViewPicker {...display} />
          {canAdd && <button type="button" className="btn primary b-newtask" onClick={onAdd}><Plus size={20} aria-hidden />{t('bNewTask')}</button>}
          <label className={subject ? 'b-filter is-on' : 'b-filter'}>
            <NIcon name="filter" size={20} aria-hidden />
            <select aria-label={t('bFilterSubject')} value={subject} onChange={(e) => set('subject', e.target.value, '')}>
              <option value="">{t('bFilterSubject')}</option>
              <option value="general">{t('general')}</option>
              {withTasks.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
            </select>
          </label>
        </div>
      </div>
      {soon > 0 && <p className="b-soon" role="status">{t('bSoon').replace('{n}', String(soon))}</p>}
      <div className="b-cols">
        <div className="b-main">
          {toReview.length > 0 && <section className="b-lane b-lane-review">
            <h2 className="b-label">{t('toReview')} · <bdi>{toReview.length}</bdi></h2>
            <ul className="b-links">{toReview.map(({ task, count }) => (
              <li key={task.id}><Link to={taskPath(task)}><strong>{task.title}</strong><span>{t('awaitingCount')}: <bdi>{count}</bdi></span></Link></li>
            ))}</ul>
          </section>}
          {sections.map((s) => <section key={s.key} className={`b-lane b-lane-${s.key}`}>
            <h2 className="b-label">{s.label}</h2>
            {list.rows(s.list)}
          </section>)}
          {!sections.length && !toReview.length && <Empty title={t(pill === 'all' && !subject ? 'bNothingOpen' : 'noMatches')} />}
        </div>
        <aside className="b-side">
          <section className="b-week pattern-dark" aria-label={t('bWeekProgress')}>
            <span className="b-week-label">{t('bWeekProgress')}</span>
            {inWeek.length > 0 ? <>
              <p className="b-week-n"><b><bdi>{doneWeek}</bdi></b> <span>{t('bOutOf').replace('{n}', String(inWeek.length))}</span></p>
              <div className="b-bar-track" role="meter" aria-valuemin={0} aria-valuemax={inWeek.length} aria-valuenow={doneWeek} aria-label={t('bWeekProgress')}><i style={{ inlineSize: `${pct}%` }} /></div>
              <p className="b-week-note">{t('bWeekNote').replace('{p}', String(pct)).replace('{n}', String(inWeek.length - doneWeek))}</p>
            </> : <p className="b-week-note">{t('bWeekNone')}</p>}
          </section>
          {rules2 && <QuickTask />}
          {courses.length > 0 && <section className="b-courses">
            <h2>{t('bByCourse')}</h2>
            <ul>{courses.map((c, i) => (
              <li key={c.id}>
                <button type="button" onClick={() => set('subject', c.id || 'general', '')} aria-label={`${t('bFilterSubject')}: ${subjects.nameOf(c.id)}`}>
                  <span>{subjects.nameOf(c.id)}</span><span><bdi>{c.n}</bdi></span>
                </button>
                <div className={i % 2 ? 'b-bar-track is-2' : 'b-bar-track'}><i style={{ inlineSize: `${(c.n / max) * 100}%` }} /></div>
              </li>
            ))}</ul>
          </section>}
        </aside>
      </div>
    </div>
  );
}
