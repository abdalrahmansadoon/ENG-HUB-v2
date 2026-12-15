import { Check, FileUp, Repeat, Upload } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { Task, TaskResponse } from '../../data/types';
import { daysBetween, formatDate, relativeDay, today, weekday } from '../../lib/dates';
import { lateDays, viewStatus } from '../../lib/tasks';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';
import { taskPath, useTaskActions } from './actions';
import { PriorityTag, StatusTag } from './tags';

interface Props { task: Task; mine?: TaskResponse; doneBy: number; subject: string; tone: number; date?: boolean; dayTag?: string }

// آخر مهمة أُنجزت للتو: صفها قد يُعاد إنشاؤه حين ينتقل بين الأقسام.
let stamped = { id: '', at: 0 };

export default function TaskRow({ task, mine, doneBy, subject, tone }: Props) {
  const { user, can } = useSession();
  const { t, lang } = usePrefs();
  const { run } = useFeedback();
  const { setStatus } = useTaskActions();
  const status = mine?.status;
  const toggle = () => {
    if (status !== 'done') stamped = { id: task.id, at: Date.now() };
    return run(() => setStatus(task, mine, 'done'));
  };
  const assigned = task.audience.includes('all') || task.audience.includes(user.uid);
  const just = status === 'done' && stamped.id === task.id && Date.now() - stamped.at < 1000;
  const now = today();
  const view = viewStatus(task, status, now);
  // مهام المراجعة تُنجز بالتسليم من صفحتها لا بالتأشير.
  const tick = assigned && !task.cancelled && !task.review;
  const show = view === 'accepted' || view === 'declined' || view === 'submitted' || view === 'review' || view === 'rejected' || view === 'cancelled' || (task.review && view === 'done');
  // الموعد: متأخرة بعدد الأيام، أو اليوم/غداً/اسم اليوم خلال أسبوع، أو التاريخ.
  const gap = daysBetween(now, task.dueDate);
  const late = !task.cancelled && status !== 'done' && gap < 0;
  const dueText = late ? `${t('late')} ${lateDays(task, mine, now)} ${t('bDays')}`
    : gap === 0 ? t('bToday') : gap === 1 ? t('bTomorrow') : gap > 1 && gap < 7 ? weekday(task.dueDate, lang) : formatDate(task.dueDate, lang);
  const soon = !late && gap >= 0 && gap <= 1;
  // على الهاتف تظهر شارة موعد واحدة في طرف الصف.
  const endText = late ? t('late') : relativeDay(task.dueDate, now, lang);
  // يسلّم بالرفع: يظهر حاله في طرف الصف.
  const handIn = task.review && assigned && !task.cancelled && status !== 'done' && status !== 'submitted' && status !== 'review';
  const first = task.details.split('\n')[0].trim();

  return (
    <li className={`row task b-trow tone-${tone} ${status ?? ''} ${task.cancelled ? 'cancelled' : ''} ${late ? 'is-late' : ''} ${tick || (task.review && assigned) ? '' : 'no-tick'}`}>
      {tick && <button className={just ? 'tick just' : 'tick'} aria-pressed={status === 'done'} aria-label={`${t('markDone')}: ${task.title}`} onClick={toggle}><span><Check size={16} strokeWidth={3} aria-hidden /></span></button>}
      {!tick && task.review && assigned && <span className={status === 'done' ? 'tick handin done' : 'tick handin'} aria-hidden="true">{status === 'done' ? <Check size={18} strokeWidth={3} /> : <FileUp size={20} />}</span>}
      <Link to={taskPath(task)} className="row-main">
        <span className="b-tags">
          <span className="b-chip-subject">{subject}</span>
          <span className={late ? 'b-chip-due is-late' : soon ? 'b-chip-due is-soon' : 'b-chip-due'}>{dueText}</span>
          <PriorityTag priority={task.priority} />
          {task.seriesId && <Repeat size={14} role="img" aria-label={t('recurring')} />}
          {!task.personal && can('tasks', task.subjectId) && <span className="b-done-by">{t('done')}: <bdi>{doneBy}</bdi></span>}
        </span>
        <strong>{task.title}</strong>
        {first && <small className="b-desc" dir="auto">{first}</small>}
        <small className="b-sub"><bdi>{subject}</bdi> · {dueText}</small>
      </Link>
      {!task.cancelled && status !== 'done' && <span className={late ? 'b-due-end is-late' : soon ? 'b-due-end is-soon' : 'b-due-end'}>{endText}</span>}
      <span className="b-state">
        {late && handIn ? <Link to={taskPath(task)} className="b-now">{t('bHandNow')}</Link>
          : handIn ? <span className="b-pill"><Upload size={16} aria-hidden />{t('bNotHanded')}</span>
          : show ? <StatusTag status={view} />
          : task.personal ? <span className="b-pill">{t('bOnlyMe')}</span> : null}
      </span>
    </li>
  );
}
