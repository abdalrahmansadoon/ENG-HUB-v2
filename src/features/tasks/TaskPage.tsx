import { CalendarPlus, ChevronDown, ClipboardList, Copy, ExternalLink, Pencil, SendHorizontal, Trash2 } from '../../ui/brandIcons';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ViewLink } from '../viewer/ViewerProvider';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Comment, Item, Profile, Quiz, ResponseStatus, Task, TaskResponse } from '../../data/types';
import { formatDay, formatShort, relativeDay, toKey, today } from '../../lib/dates';
import { memberOptions, viewStatus } from '../../lib/tasks';
import { itemKind, safeUrl } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Avatar, BackLink, Dialog, Empty, PageHead, Status } from '../../ui/kit';
import ShareButton from '../chat/ShareButton';
import AskAiButton from '../ai/AskAi';
import { joinContext } from '../../lib/ai';
import { usePrefs } from '../../ui/prefs';
import { memberTone } from '../../ui/tone';
import SessionForm from '../study/SessionForm';
import { KindIcon } from '../subjects/KindIcon';
import { useSubjects } from '../useSubjects';
import { PersonButton } from '../people/Person';
import { useTaskActions } from './actions';
import SubmissionBox from './SubmissionBox';
import { useStamp } from './Submissions';
import { PriorityTag, priorityKeys, StatusTag } from './tags';
import TaskForm from './TaskForm';
import Tracking from './Tracking';
import { Deadline, Peers, StageList, useLeft, useNow } from './TaskParts';
import { useTasks } from './useTasks';

export default function TaskPage({ personal = false }: { personal?: boolean }) {
  const { taskId = '' } = useParams();
  const { user, name, rules2, rulesOld } = useSession();
  const task = useDoc<Task>(!personal ? `tasks/${taskId}` : rules2 ? `users/${user.uid}/tasks/${taskId}` : null);
  const { t } = usePrefs();
  // المهمة الخاصة تنتظر التأكد من القواعد قبل أن نقول إنها غير موجودة.
  const loading = task.loading || (personal && !rules2 && !rulesOld);
  if (loading || !task.data) {
    return <><BackLink to="/tasks" />{loading ? <Status loading /> : <Empty page title={t('notFound')} />}</>;
  }
  const data: Task = personal ? { ...task.data, personal: true, audience: [user.uid], createdBy: user.uid } : task.data;
  const own: TaskResponse[] | null = personal
    ? (data.done ? [{ id: user.uid, status: 'done', name, updatedAt: data.doneAt ?? data.createdAt }] : [])
    : null;
  return <TaskView key={`${personal}-${taskId}`} task={data} own={own} />;
}

function TaskView({ task, own }: { task: Task; own: TaskResponse[] | null }) {
  const navigate = useNavigate();
  const { user, can, rules3 } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const subjects = useSubjects();
  const { setStatus, remove } = useTaskActions();
  const log = useLog();
  const [planning, setPlanning] = useState(false);
  const shared = useCollection<TaskResponse>(own ? null : `tasks/${task.id}/responses`);
  const responses = own ? { data: own, loading: false, error: null } : shared;
  const profiles = useCollection<Profile>('profiles');
  const item = useDoc<Item>(task.itemId ? `items/${task.itemId}` : null);
  const quiz = useDoc<Quiz>(task.quizId ? `quizzes/${task.quizId}` : null);
  const all = useTasks();
  const later = task.seriesId ? all.data.filter((x) => x.seriesId === task.seriesId && Boolean(x.personal) === Boolean(task.personal) && x.dueDate > task.dueDate) : [];
  const [dialog, setDialog] = useState<'edit' | 'copy' | 'delete' | null>(null);

  const mine = responses.data.find((r) => r.id === user.uid);
  const assigned = task.audience.includes('all') || task.audience.includes(user.uid);
  // صاحب المهمة الخاصة يديرها، ومهام الدفعة يديرها المشرف أو مشرف مادتها.
  const lead = !task.personal && can('tasks', task.subjectId);
  const manage = task.personal || lead;
  const options = memberOptions(task, mine);
  const members = profiles.data.filter((p) => task.audience.includes('all') || task.audience.includes(p.id));
  const nameOf = (uid: string) => profiles.data.find((p) => p.id === uid)?.name;
  const view = viewStatus(task, mine?.status, today());
  const links = (task.links ?? []).filter((a) => safeUrl(a.url));

  const destroy = async (following: Task[]) => {
    setDialog(null);
    if (!(await run(() => remove(task, following), 'deleted'))) return;
    if (!task.personal) log('task.delete', task.title);
    navigate('/tasks');
  };
  const askDelete = async () => {
    if (later.length) setDialog('delete');
    else if (await confirm(task.personal ? 'confirmPersonal' : 'confirmTask')) await destroy([]);
  };
  const respond = (status: ResponseStatus) => run(() => setStatus(task, mine, status));

  const info: [string, string][] = [];
  if (!task.personal) {
    info.push([t('owner'), nameOf(task.createdBy) ?? '–']);
    info.push([t('assignees'), task.audience.includes('all') ? t('everyone') : members.map((m) => m.name).join('، ') || '–']);
  }
  if (task.startDate) info.push([t('startDate'), formatDay(task.startDate, lang)]);
  info.push([t('priority'), t(priorityKeys[task.priority ?? 'normal'])]);
  info.push([t('createdOn'), formatShort(task.createdAt, lang)]);

  const subject = subjects.nameOf(task.subjectId);
  const now = useNow(!task.cancelled);
  const left = useLeft(task, now);
  const createdDay = toKey(new Date(task.createdAt || Date.now()));
  const since = relativeDay(createdDay, today(), lang);
  const audience = task.personal ? t('personal') : task.audience.includes('all') ? t('bAudAll') : t('bAudSome');

  return (
    <>
      <PageHead title={task.title}>
        <p>{[subject, !task.personal && `${t('bPublished')} ${since}`, `${t('bDueAt')} ${formatDay(task.dueDate, lang)}`].filter(Boolean).join(' · ')}</p>
      </PageHead>
      <nav className="b-crumbs" aria-label={t('tasks')}>
        <Link to="/tasks">{t('tasks')}</Link><span aria-hidden>/</span><span aria-current="page">{task.title}</span>
        <div className="tools">
          {!task.personal && !task.cancelled && <ShareButton to={`/tasks/${task.id}`} title={task.title} />}
          {manage && <>
            <button className="icon-btn" onClick={() => setDialog('copy')} aria-label={t('duplicate')}><Copy size={18} aria-hidden /></button>
            <button className="icon-btn" onClick={() => setDialog('edit')} aria-label={t('edit')}><Pencil size={18} aria-hidden /></button>
            <button className="icon-btn danger" onClick={askDelete} aria-label={t('delete')}><Trash2 size={18} aria-hidden /></button>
          </>}
        </div>
      </nav>
      <div className="task-page b-taskpage">
        <div className="task-head">
          <section className="b-card b-need">
            <p className="b-tags">
              <span className={`b-chip-subject tone-${subjects.tone(task.subjectId)}`}>{subject}</span>
              {!task.cancelled && <span className={left.over ? 'b-chip-due is-late' : left.soon ? 'b-chip-due is-soon' : 'b-chip-due'}>{left.text}</span>}
              <span className="b-chip-plain">{audience}</span>
              <PriorityTag priority={task.priority} />
              {task.seriesId && <span className="b-chip-plain">{t('recurring')}</span>}
            </p>
            <h2>{t('bRequired')}</h2>
            {task.cancelled && <p className="notice">{t('cancelledNote')}</p>}
            {task.details ? <p className="pre b-text" dir="auto">{task.details}</p> : !task.criteria && <p className="muted">{t('bNoDetails')}</p>}
            {task.criteria && <><h3>{t('criteria')}</h3><p className="pre b-text" dir="auto">{task.criteria}</p></>}
            {(links.length > 0 || item.data || quiz.data) && <ul className="b-attach">
              {item.data && <li><Link to={`/subjects/${item.data.subjectId}/items/${item.data.id}`} className="b-file"><span className="b-file-ico"><KindIcon kind={itemKind(item.data.url)} size={20} /></span><span><b>{item.data.title}</b></span><span className="b-open">{t('bOpen')}</span></Link></li>}
              {quiz.data && <li><Link to={`/quizzes/${quiz.data.id}`} className="b-file"><span className="b-file-ico"><ClipboardList size={20} aria-hidden /></span><span><b>{quiz.data.title}</b></span><span className="b-open">{t('bOpen')}</span></Link></li>}
              {links.map((a, i) => {
                const url = safeUrl(a.url);
                const host = new URL(url).hostname;
                return <li key={`${a.url}-${i}`}><ViewLink url={url} name={a.name} className="b-file">
                  <span className="b-file-ico"><ExternalLink size={20} aria-hidden /></span>
                  <span><b><bdi>{a.name}</bdi></b>{a.name !== host && <small><bdi dir="ltr">{host}</bdi></small>}</span><span className="b-open">{t('bOpen')}</span>
                </ViewLink></li>;
              })}
            </ul>}
            {!task.cancelled && <AskAiButton label={t('aiAsk')} suggestions={['aiTaskPlan', 'aiExplain', 'aiSteps']} context={joinContext([`مهمة: ${task.title}`, `المادة: ${subject}`, `موعد التسليم: ${task.dueDate}`, task.details, task.criteria && `المعايير: ${task.criteria}`])} />}
          </section>
          {assigned && task.review && !task.personal && !task.cancelled && <SubmissionBox task={task} mine={mine} disabled={responses.loading} />}
        </div>

        <div className="task-side">
          {!task.cancelled && mine?.status !== 'done' && <Deadline task={task} />}
          {rules3 && assigned && !task.cancelled && mine?.status !== 'done' && (
            <button type="button" className="btn tonal no-print" onClick={() => setPlanning(true)}><CalendarPlus size={18} aria-hidden />{t('planForTask')}</button>
          )}
          {planning && <SessionForm preset={{ taskId: task.id, subjectId: task.subjectId, goal: task.title.slice(0, 200) }} onClose={() => setPlanning(false)} />}
          {assigned && !task.cancelled && (
            <section className="b-card b-status no-print">
              <h2>{t('myStatus')}</h2>
              {!task.personal && <StageList task={task} mine={mine} view={view} since={since} />}
              {task.personal ? (
                <button className={mine ? 'btn tonal' : 'btn primary'} aria-pressed={Boolean(mine)} onClick={() => respond('done')}>{t(mine ? 'undo' : 'markDone')}</button>
              ) : options.reply && (
                <div className="segmented respond" role="group" aria-label={t('myReply')}>
                  {([['accepted', 'accept'], ['done', 'markDone'], ['declined', 'decline']] as const).filter(([status]) => status !== 'done' || options.done).map(([status, label]) => (
                    <button key={status} className={status} aria-pressed={mine?.status === status} disabled={responses.loading}
                      onClick={() => respond(status)}>{t(mine?.status === status ? status : label)}</button>
                  ))}
                </div>
              )}
            </section>
          )}
          <section className="b-card">
            <h2>{t('taskInfo')}</h2>
            <dl className="info b-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi>{v}</bdi></dd></div>)}</dl>
          </section>
          {!task.personal && !responses.loading && !profiles.loading && members.length > 0 && <Peers members={members} responses={responses.data} />}
          {!task.personal && !lead && <details className="group b-replies">
            <summary><span>{t('replies')}</span><ChevronDown size={20} aria-hidden /></summary>
            <Status loading={responses.loading || profiles.loading} error={responses.error ?? profiles.error} />
            {!responses.loading && members.length > 0 && <ul className="card">
              {members.map((m) => (
                <li key={m.id} className="row">
                  <PersonButton uid={m.id} name={m.name} className="row-person"><Avatar name={m.name} url={m.photoURL} size="small" tone={memberTone(m.id)} /><bdi>{m.name}</bdi></PersonButton>
                  <StatusTag status={viewStatus(task, responses.data.find((r) => r.id === m.id)?.status, today())} />
                </li>
              ))}
            </ul>}
          </details>}
        </div>

        {!task.personal && <div className="task-talk">
          {lead && <>
            <Status loading={responses.loading || profiles.loading} error={responses.error ?? profiles.error} />
            {!responses.loading && !profiles.loading && !responses.error && <Tracking task={task} members={members} responses={responses.data} />}
          </>}
          <Comments task={task} profiles={profiles.data} />
          <Activity task={task} responses={responses.data} nameOf={nameOf} />
        </div>}
      </div>
      {dialog === 'edit' && <TaskForm task={task} later={later} onClose={() => setDialog(null)} />}
      {dialog === 'copy' && <TaskForm copy={task} onClose={() => setDialog(null)} />}
      {dialog === 'delete' && <Dialog title={t('delete')} onClose={() => setDialog(null)}>
        <p>{t('seriesDelete')}</p>
        <div className="menu">
          <button className="btn danger" onClick={() => destroy([])}>{t('deleteOnly')}</button>
          <button className="btn danger" onClick={() => destroy(later)}><span>{t('deleteFollowing')} (<bdi>{later.length + 1}</bdi>)</span></button>
          <button className="btn" onClick={() => setDialog(null)}>{t('cancel')}</button>
        </div>
      </Dialog>}
    </>
  );
}

function Comments({ task, profiles }: { task: Task; profiles: (Profile & { id: string })[] }) {
  const store = useStore();
  const { user, name, can } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm } = useFeedback();
  const lead = can('tasks', task.subjectId);
  const base = `tasks/${task.id}/comments`;
  const comments = useCollection<Comment>(base, { orderBy: ['createdAt', 'asc'] });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const open = lead || !task.noComments;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    if (await run(() => store.add(base, { uid: user.uid, name, text: value, createdAt: NOW }))) setText('');
    setSending(false);
  };
  return (
    <section className="group comments">
      <h2>{t('comments')}</h2>
      <Status loading={comments.loading} error={comments.error} />
      {!comments.loading && !comments.data.length && open && <p className="muted">{t('noComments')}</p>}
      {comments.data.length > 0 && <ul className="thread">
        {comments.data.map((c) => (
          <li key={c.id} className="comment">
            <PersonButton uid={c.uid} name={c.name}><Avatar name={c.name} url={profiles.find((p) => p.id === c.uid)?.photoURL} size="small" tone={memberTone(c.uid)} /></PersonButton>
            <div className="comment-body"><span className="meta"><PersonButton uid={c.uid} name={c.name}><strong><bdi>{c.name}</bdi></strong></PersonButton><span>{formatShort(c.createdAt, lang)}</span></span><p className="pre" dir="auto">{c.text}</p></div>
            {(lead || can('chat') || c.uid === user.uid) && <button className="icon-btn plain no-print" aria-label={t('delete')}
              onClick={async () => { if (await confirm('confirmComment')) await run(() => store.remove(`${base}/${c.id}`)); }}><Trash2 size={16} aria-hidden /></button>}
          </li>
        ))}
      </ul>}
      {open ? (
        <form className="reply-box no-print" onSubmit={send}>
          <textarea rows={1} maxLength={1000} aria-label={t('writeComment')} placeholder={t('writeComment')} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn primary send" aria-label={t('send')} disabled={!text.trim() || sending}><SendHorizontal size={20} className="flip" aria-hidden /></button>
        </form>
      ) : <p className="muted">{t('commentsClosed')}</p>}
    </section>
  );
}

/** سجل مختصر مستخلص من تواريخ المهمة وردودها. */
function Activity({ task, responses, nameOf }: { task: Task; responses: TaskResponse[]; nameOf(uid: string): string | undefined }) {
  const { t } = usePrefs();
  const stamp = useStamp();
  const events = [
    { key: 'created', at: task.createdAt, text: `${nameOf(task.createdBy) ?? ''} ${t('evCreated')}` },
    ...responses.flatMap((r) => [
      ...(r.startedAt ? [{ key: `s-${r.id}`, at: r.startedAt, text: `${r.name} ${t('evStarted')}` }] : []),
      ...(r.submittedAt ? [{ key: `h-${r.id}`, at: r.submittedAt, text: `${r.name} ${t('evSubmitted')} ${r.version ?? 1}` }] : []),
      ...(r.reviewedAt ? [{ key: `r-${r.id}`, at: r.reviewedAt, text: `${t('evReviewed')} ${r.name}` }] : []),
    ]),
  ].sort((a, b) => b.at - a.at).slice(0, 20);
  return (
    <details className="group no-print">
      <summary><span>{t('activityLog')} (<bdi>{events.length}</bdi>)</span><ChevronDown size={20} aria-hidden /></summary>
      <ol className="activity">{events.map((e) => <li key={e.key}><span>{e.text}</span><time>{stamp(e.at)}</time></li>)}</ol>
    </details>
  );
}
