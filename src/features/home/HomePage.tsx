import NibrasIcon from '../../ui/NibrasIcon';
import { Flame, NIcon } from '../../ui/brandIcons';
import { Link, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../../Layout';
import { aiConfigured } from '../../lib/ai';
import { useAiSettings } from '../ai/useAiSettings';
import { useCollection, useSession } from '../../data/context';
import type { Item, Progress, Task } from '../../data/types';
import { formatClock, formatDay, relativeDay, startOfDay, today } from '../../lib/dates';
import { byUrgency } from '../../lib/tasks';
import { PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { kindKeys, useAnnouncements } from '../announcements/useAnnouncements';
import { PushPrompt } from '../inbox/DeviceAlerts';
import { useWatchList } from '../subjects/useWatchList';
import { savedTerm } from '../subjects/terms';
import { taskPath } from '../tasks/actions';
import { useTaskList } from '../tasks/useTaskList';
import { useSubjects } from '../useSubjects';

/** وقت المذاكرة بصيغة 2h15m كما في التصميم. */
const hm = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)}h${minutes % 60 ? `${minutes % 60}m` : ''}` : `${minutes}m`);

/** رأس بطاقة: أيقونة وعنوان في البداية، ورابط بسهم في النهاية. */
function CardHead({ icon, title, to, more }: { icon: string; title: string; to?: string; more?: string }) {
  return (
    <div className="card-head">
      <h2><NIcon name={icon} size={20} aria-hidden />{title}</h2>
      {to && more && <Link to={to} className="h-more">{more}<NIcon name="arrow-right" size={16} className="flip" aria-hidden /></Link>}
    </div>
  );
}

export default function HomePage() {
  const { user, name, rules3 } = useSession();
  const { t, lang } = usePrefs();
  const { planner } = useOutletContext<ShellContext>();
  const aiOn = useAiSettings().enabled && aiConfigured;
  const { tasks, ready, waiting, mine, byTask } = useTaskList();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const progress = useCollection<Progress>(`users/${user.uid}/progress`);
  const announcements = useAnnouncements();

  const now = today();
  const [year, term] = savedTerm();
  const termSubjects = subjects.data.filter((s) => s.year === year && s.term === term);
  const studied = new Set(progress.data.map((p) => p.id));
  const termItems = termSubjects.flatMap((s) => items.data.filter((i) => i.subjectId === s.id).sort((a, b) => a.createdAt - b.createdAt));
  const lectures = termItems.filter((i) => i.category === 'lectures');
  // «تابع» هي أول محاضرة لم تُذاكر في أول مادة بدأتها، وإلا أول محاضرة متبقية.
  const remaining = lectures.filter((i) => !studied.has(i.id));
  const next = progress.loading ? undefined : remaining.find((i) => termItems.some((x) => x.subjectId === i.subjectId && studied.has(x.id))) ?? remaining[0];
  const watch = useWatchList(next?.subjectId ?? '', next ? [next.id] : []);

  // مهام العضو المفتوحة والمنجزة
  const assigned = ready.filter((x) => !x.cancelled && (x.audience.includes('all') || x.audience.includes(user.uid)));
  const isDone = (x: Task) => mine(x.id) === 'done';
  const open = assigned.filter((x) => !isDone(x) && mine(x.id) !== 'declined').sort(byUrgency);
  const dueToday = assigned.filter((x) => x.dueDate === now && mine(x.id) !== 'declined');
  const dueDone = dueToday.filter(isDone).length;
  void byTask; void startOfDay;

  // جدول اليوم: جلسات المذاكرة المجدولة ومواعيد الإعلانات
  const sessionsToday = rules3 ? planner.sessions.filter((s) => s.date === now && s.status !== 'skipped') : [];
  const noticesToday = announcements.data.filter((a) => a.date === now);
  const schedule = [
    ...sessionsToday.map((s) => ({ key: `s${s.id}`, time: s.start, title: s.goal || subjects.nameOf(s.subjectId), sub: [subjects.nameOf(s.subjectId), s.planned && `${s.planned} ${t('minutes')}`].filter(Boolean).join(' · '), tag: t('aSession'), color: 'blue', to: '/calendar' })),
    ...noticesToday.map((a) => ({ key: `a${a.id}`, time: '', title: a.title, sub: subjects.nameOf(a.subjectId), tag: t(kindKeys[a.kind]), color: 'cyan', to: `/announcements#${a.id}` })),
  ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

  const pinned = announcements.data.find((a) => a.pinned) ?? announcements.data[0];
  const first = name.trim().split(/\s+/)[0];
  const planned = rules3 && !planner.loading && !planner.error;
  const minutesToday = planner.minutes[now] ?? 0;

  // محاضرة المتابعة: موضع آخر جزء شوهد
  const parts = next ? Object.values(watch[next.id]?.parts ?? {}).filter((p) => p.dur > 0).sort((a, b) => b.at - a.at) : [];
  const last = parts[0];
  const percent = last ? Math.round((Math.min(last.pos, last.dur) / last.dur) * 100) : 0;
  const nth = next ? lectures.filter((i) => i.subjectId === next.subjectId) : [];
  const nthNo = next ? next.number ?? nth.findIndex((i) => i.id === next.id) + 1 : 0;

  const taskTag = (x: Task) => (x.dueDate < now ? { text: t('late'), cls: 'red' } : x.dueDate <= now ? { text: relativeDay(x.dueDate, now, lang), cls: 'amber' } : { text: relativeDay(x.dueDate, now, lang), cls: 'blue' });
  const shown = open.slice(0, 3);

  return (
    <div className="h-home">
      <PageHead title={`${t('g0Hello')} ${first}`} sub={t('aClassLine')} crumb={t('home')}>
        <Link to="/calendar" className="btn small h-date"><NIcon name="calendar" size={16} aria-hidden /><bdi>{formatDay(now, lang)}</bdi></Link>
      </PageHead>

      <div className="h-top">
        <section className="hero-card h-hero">
          <div>
            <p className="h-chip"><NIcon name="play" size={15} aria-hidden />{t('g0Resume')}</p>
            {next ? <>
              <h2 dir="auto">{subjects.nameOf(next.subjectId)}</h2>
              <p className="h-hero-sub" dir="auto">{t('aLectureN').replace('{n}', String(nthNo || ''))} · {next.title}</p>
            </> : <>
              <h2>{t('g0NoLecture')}</h2>
            </>}
          </div>
          <div className="h-hero-foot">
            {next
              ? <Link className="h-go" to={`/subjects/${next.subjectId}/items/${next.id}`}><NIcon name="play" size={15} aria-hidden />{t(last ? 'g0Resume' : 'aStartLecture')}</Link>
              : <Link className="h-go" to="/subjects"><NIcon name="book" size={15} aria-hidden />{t('g0BrowseCourses')}</Link>}
            {next && (
              <div className="h-hero-bar">
                <p><span>{t('g0LectureProgress')}</span><bdi className="num">{percent}%</bdi></p>
                <span className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={t('g0LectureProgress')}><i style={{ inlineSize: `${percent}%` }} /></span>
              </div>
            )}
          </div>
        </section>

        <section className="card h-sum">
          <CardHead icon="chart-bar" title={t('g0Summary')} />
          <dl>
            <div><span className="tile cyan"><NIcon name="timer" size={20} aria-hidden /></span><dt>{t('g0StudyTime')}</dt><dd className="num">{planned ? hm(minutesToday) : '—'}</dd></div>
            <div><span className="tile blue"><NIcon name="task" size={20} aria-hidden /></span><dt>{t('g0TasksDone')}</dt><dd className="num">{waiting ? '—' : `${dueDone} / ${dueToday.length}`}</dd></div>
            <div><span className="tile amber"><Flame size={20} aria-hidden /></span><dt>{t('g0StreakDays')}</dt><dd className="num">{planned ? planner.streak : '—'}</dd></div>
          </dl>
        </section>
      </div>

      <div className="h-grid">
        <section className="card h-sched">
          <CardHead icon="calendar" title={t('aTodaySchedule')} to="/calendar" more={t('g0Calendar')} />
          <Status loading={rules3 && planner.loading} error={planner.error} />
          {!planner.loading && !planner.error && !schedule.length && <p className="h-empty">{t('g0ScheduleNone')}</p>}
          <ul className="list">{schedule.slice(0, 4).map((r) => (
            <li key={r.key}><Link to={r.to} className="row h-row">
              <bdi className="h-time num">{r.time ? formatClock(r.time, lang) : t('g0Today')}</bdi>
              <i className={`h-bar ${r.color}`} aria-hidden="true" />
              <span className="row-main"><strong className="row-title" dir="auto">{r.title}</strong><span className="row-sub">{r.sub}</span></span>
              <span className={`tag ${r.color}`}>{r.tag}</span>
            </Link></li>
          ))}</ul>
        </section>

        <div className="h-side">
          <section className="card h-tasks">
            <CardHead icon="task" title={t('g0Nearest')} to="/tasks" more={t('g0AllTasks')} />
            <Status loading={waiting} error={tasks.error} />
            {!waiting && !tasks.error && !shown.length && <p className="h-empty">{t('g0TasksNone')}</p>}
            <ul className="list">{shown.map((x) => {
              const tag = taskTag(x);
              return (
                <li key={x.id}><Link to={taskPath(x)} className="row h-row">
                  <span className="tile"><NIcon name="task" size={20} aria-hidden /></span>
                  <span className="row-main"><strong className="row-title" dir="auto">{x.title}</strong><span className="row-sub">{subjects.nameOf(x.subjectId)}</span></span>
                  <span className={`tag ${tag.cls}`}>{tag.text}</span>
                </Link></li>
              );
            })}</ul>
          </section>
          {aiOn && (
            <section className="card h-ai">
              <div className="h-ai-top"><NibrasIcon size={44} /><div><h2>{t('g0AiTitle')}</h2><p>{t('g0AiSub')}</p></div></div>
              <Link to="/assistant" className="btn primary block">{t('g0OpenAi')}<NIcon name="arrow-right" size={16} className="flip" aria-hidden /></Link>
            </section>
          )}
        </div>

        {pinned && (
          <Link to={`/announcements#${pinned.id}`} className="card notice-card h-pin">
            <h2><NIcon name="pin" size={20} aria-hidden />{t(pinned.pinned ? 'g0LastPinned' : 'g0LastNotice')}</h2>
            <strong dir="auto">{pinned.title}</strong>
            {pinned.body && <p dir="auto">{pinned.body}</p>}
          </Link>
        )}
      </div>
      <PushPrompt />
    </div>
  );
}
