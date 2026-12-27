import { Check, ClipboardList } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Task, TaskResponse } from '../../data/types';
import { relativeDay, today } from '../../lib/dates';
import { viewStatus, type ViewStatus } from '../../lib/tasks';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import { taskPath, useTaskActions } from './actions';
import { statusKeys } from './tags';

interface Props { task: Task; mine?: TaskResponse; doneBy: number; subject: string; tone: number; date?: boolean; dayTag?: string }

/** لون وسم الحالة ونصه في قوائم المهام: المنتظرة كهرمانية، المتأخرة حمراء، المنجزة خضراء، الخاصة سماوية. */
export function useStateTag(task: Task, mine?: TaskResponse): { view: ViewStatus; cls: string; text: string; group: 'late' | 'done' | 'wait' } {
  const { t } = usePrefs();
  const view = viewStatus(task, mine?.status, today());
  if (view === 'done') return { view, cls: 'green', text: t('g1Done'), group: 'done' };
  if (view === 'late') return { view, cls: 'red', text: t('late'), group: 'late' };
  if (view === 'rejected') return { view, cls: 'red', text: t(statusKeys[view]), group: 'wait' };
  if (view === 'declined' || view === 'cancelled') return { view, cls: 'gray', text: t(statusKeys[view]), group: 'done' };
  if (view === 'accepted' || view === 'submitted' || view === 'review') return { view, cls: 'blue', text: t(statusKeys[view]), group: 'wait' };
  if (task.personal) return { view, cls: 'cyan', text: t('g1Private'), group: 'wait' };
  return { view, cls: 'amber', text: t('g1Waiting'), group: 'wait' };
}

/** المجموعة في المصفوفة: منتظرة أو متأخرة أو منجزة (وما أُغلق باعتذار أو إلغاء). */
export function stateGroup(task: Task, mine?: TaskResponse): 'late' | 'done' | 'wait' {
  const view = viewStatus(task, mine?.status, today());
  if (view === 'done' || view === 'declined' || view === 'cancelled') return 'done';
  return view === 'late' ? 'late' : 'wait';
}

/** قارئ الحالة والموعد المشترك بين الصف والبطاقة. */
export function useTaskMeta(task: Task, mine: TaskResponse | undefined) {
  const { user } = useSession();
  const { lang } = usePrefs();
  const tag = useStateTag(task, mine);
  const assigned = task.audience.includes('all') || task.audience.includes(user.uid);
  const due = relativeDay(task.dueDate, today(), lang);
  // مهام المراجعة تُنجز بالتسليم من صفحتها لا بالتأشير.
  const tick = assigned && !task.cancelled && !task.review;
  return { tag, assigned, due, tick };
}

export default function TaskRow({ task, mine, subject, tone }: Props) {
  const { t } = usePrefs();
  const { run } = useFeedback();
  const { setStatus } = useTaskActions();
  const { tag, due, tick } = useTaskMeta(task, mine);
  const done = mine?.status === 'done';
  const toggle = () => run(() => setStatus(task, mine, 'done'));
  return (
    <li className={`row g1-trow tone-${tone}${done ? ' is-done' : ''}${tag.view === 'late' ? ' is-late' : ''}`}>
      {tick
        ? <button type="button" className="tile g1-tick" aria-pressed={done} aria-label={`${t('markDone')}: ${task.title}`} onClick={toggle}>{done ? <Check size={20} aria-hidden /> : <ClipboardList size={20} aria-hidden />}</button>
        : <span className="tile g1-tick is-static" aria-hidden="true">{done ? <Check size={20} /> : <ClipboardList size={20} />}</span>}
      <Link to={taskPath(task)} className="row-main g1-main">
        <span className="row-title" dir="auto">{task.title}</span>
        <span className="row-sub"><bdi>{subject}</bdi> <i aria-hidden>·</i> {due}</span>
      </Link>
      <span className={`tag ${tag.cls} row-end`}>{tag.text}</span>
    </li>
  );
}
