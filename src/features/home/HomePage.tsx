import NibrasIcon from '../../ui/NibrasIcon';
import { NIcon } from '../../ui/brandIcons';
import { type ReactNode } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../../Layout';
import { aiConfigured } from '../../lib/ai';
import { useAiSettings } from '../ai/useAiSettings';
import { useCollection, useSession } from '../../data/context';
import type { Item, Progress, Task } from '../../data/types';
import { formatClock, formatDate, relativeDay, startOfDay, toKey, today, weekday } from '../../lib/dates';
import { streakKey } from '../../lib/home';
import { weekDays } from '../../lib/planner';
import { windowState } from '../../lib/quiz';
import { byUrgency } from '../../lib/tasks';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { kindKeys, useAnnouncements } from '../announcements/useAnnouncements';
import { PushPrompt } from '../inbox/DeviceAlerts';
import { useQuizzes } from '../quizzes/useQuizzes';
import { useWatchList } from '../subjects/useWatchList';
import { savedTerm, terms } from '../subjects/terms';
import { taskPath, useTaskActions } from '../tasks/actions';
import { useTaskList } from '../tasks/useTaskList';
import { useSubjects } from '../useSubjects';
import { useFeedback } from '../../ui/feedback';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (minutes: number) => `${Math.floor(minutes / 60)}:${pad(minutes % 60)}`;
const clock = (sec: number) => `${pad(Math.floor(sec / 60))}:${pad(Math.floor(sec % 60))}`;

/** عنوان لوحة: نص للكمبيوتر ونص أقصر للهاتف، ورابط «الكل». */
function PanelHead({ title, short, to, more, moreShort }: { title: string; short?: string; to: string; more: string; moreShort?: string }) {
  return (
    <div className="hm-panel-head">
      <h2><span className={short ? 'd-only' : ''}>{title}</span>{short && <span className="m-only">{short}</span>}</h2>
      <Link to={to}><span className={moreShort ? 'd-only' : ''}>{more}</span>{moreShort && <span className="m-only">{moreShort}</span>}</Link>
    </div>
  );
}

export default function HomePage() {
  const { user, name, rules3 } = useSession();
  const { t, lang } = usePrefs();
  const { run } = useFeedback();
  const { planner } = useOutletContext<ShellContext>();
  const aiOn = useAiSettings().enabled && aiConfigured;
  const { tasks, ready, waiting, mine, byTask } = useTaskList();
  const { setStatus } = useTaskActions();
  const subjects = useSubjects();
  const items = useCollection<Item>('items');
  const quizzes = useQuizzes();
  const progress = useCollection<Progress>(`users/${user.uid}/progress`);
  const announcements = useAnnouncements();

  const now = today();
  const [year, term] = savedTerm();
  const termSubjects = subjects.data.filter((s) => s.year === year && s.term === term);
  const studied = new Set(progress.data.map((p) => p.id));
  const termItems = termSubjects.flatMap((s) => items.data.filter((i) => i.subjectId === s.id).sort((a, b) => a.createdAt - b.createdAt));
  const lectures = termItems.filter((i) => i.category === 'lectures');
  // «أكمل» هي أول محاضرة لم تُذاكر في أول مادة بدأتها، وإلا أول محاضرة متبقية.
  const remaining = lectures.filter((i) => !studied.has(i.id));
  const next = progress.loading ? undefined : remaining.find((i) => termItems.some((x) => x.subjectId === i.subjectId && studied.has(x.id))) ?? remaining[0];
  const watch = useWatchList(next?.subjectId ?? '', next ? [next.id] : []);

  // مهام العضو المفتوحة والمنجزة اليوم
  const assigned = ready.filter((x) => !x.cancelled && (x.audience.includes('all') || x.audience.includes(user.uid)));
  const response = (id: string) => byTask[id]?.find((r) => r.id === user.uid);
  const isDone = (x: Task) => mine(x.id) === 'done';
  const open = assigned.filter((x) => !isDone(x) && mine(x.id) !== 'declined').sort(byUrgency);
  const doneToday = assigned.filter((x) => isDone(x) && (response(x.id)?.updatedAt ?? 0) >= startOfDay(now)).sort((a, b) => (response(b.id)?.updatedAt ?? 0) - (response(a.id)?.updatedAt ?? 0));
  const dueToday = assigned.filter((x) => x.dueDate === now && mine(x.id) !== 'declined');
  const dueDone = dueToday.filter(isDone).length;
  const left = dueToday.length - dueDone;
  const week = weekDays(now);
  const weekTasks = open.filter((x) => x.dueDate >= week[0] && x.dueDate <= week[6]).length;
  const shownTasks = [...open.slice(0, doneToday.length ? 3 : 4), ...doneToday.slice(0, 1)];

  // جدول اليوم: جلسات المذاكرة المجدولة ومواعيد الإعلانات
  const sessionsToday = rules3 ? planner.sessions.filter((s) => s.date === now && s.status !== 'skipped') : [];
  const noticesToday = announcements.data.filter((a) => a.date === now);
  const schedule = [
    ...sessionsToday.map((s) => ({ key: `s${s.id}`, time: s.start, title: s.goal || subjects.nameOf(s.subjectId), sub: [s.start && formatClock(s.start, lang), s.planned && `${s.planned} ${t('minutes')}`].filter(Boolean).join(' · '), tag: t('aSession'), tone: subjects.tone(s.subjectId), icon: 'timer', to: '/calendar' })),
    ...noticesToday.map((a) => ({ key: `a${a.id}`, time: '', title: a.title, sub: subjects.nameOf(a.subjectId), tag: t(kindKeys[a.kind]), tone: subjects.tone(a.subjectId), icon: 'megaphone', to: `/announcements#${a.id}` })),
  ].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

  // الاختبارات القادمة: المنشورة غير المغلقة، المفتوحة أولاً ثم الأقرب موعداً
  const stamp = Date.now();
  const upcomingQuizzes = quizzes.data.filter((q) => q.published && windowState(q, stamp) !== 'closed')
    .sort((a, b) => Number(windowState(a, stamp) === 'soon') - Number(windowState(b, stamp) === 'soon') || (a.opensAt || a.closesAt || a.createdAt) - (b.opensAt || b.closesAt || b.createdAt));
  const practice = upcomingQuizzes.find((q) => q.mode === 'practice' && windowState(q, stamp) === 'open');

  // ساعات الأسبوع
  const weekMinutes = week.map((d) => (rules3 ? planner.minutes[d] ?? 0 : 0));
  const weekTotal = weekMinutes.reduce((a, b) => a + b, 0);
  const peak = Math.max(...weekMinutes, 1);

  const pinned = announcements.data.find((a) => a.pinned) ?? announcements.data[0];
  const ago = (ms: number) => {
    const rtf = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { numeric: 'auto' });
    const mins = Math.round((ms - Date.now()) / 60_000);
    return Math.abs(mins) < 60 ? rtf.format(mins || -1, 'minute') : Math.abs(mins) < 1440 ? rtf.format(Math.round(mins / 60), 'hour') : rtf.format(Math.round(mins / 1440), 'day');
  };

  const first = name.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const termKey = terms.find(([v]) => v === term)?.[1] === 'term2' ? 'aSemester2' : 'aSemester1';
  const streak = planner.loading || planner.error ? 0 : planner.streak;
  const minutesToday = planner.minutes[now] ?? 0;

  // محاضرة المتابعة: موضع آخر جزء شوهد
  const parts = next ? Object.values(watch[next.id]?.parts ?? {}).filter((p) => p.dur > 0).sort((a, b) => b.at - a.at) : [];
  const last = parts[0];
  const position = last ? Math.min(last.pos, last.dur) : 0;
  const nth = next ? lectures.filter((i) => i.subjectId === next.subjectId) : [];
  const nthNo = next ? next.number ?? nth.findIndex((i) => i.id === next.id) + 1 : 0;

  const taskTag = (x: Task) => {
    if (x.dueDate < now) return { text: t('late'), cls: 'bad' };
    return { text: relativeDay(x.dueDate, now, lang), cls: x.dueDate === now ? 'warn' : 'soft' };
  };

  const panel = (cls: string, children: ReactNode) => <section className={`hm-panel ${cls}`}>{children}</section>;

  return (
    <div className="hm">
      <header className="hm-head">
        <p className="hm-date" dir="ltr">{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'long' }).format(new Date())}</p>
        <h1>{t(hour < 12 ? 'aGreetMorning' : 'aGreetEvening')} <bdi>{first}</bdi></h1>
        <p className="hm-sub d-only">{t('aClassLine')} · {t(termKey)}</p>
      </header>
      <PushPrompt />

      <div className="hm-top">
        {next && (
          <section className="hm-hero">
            <span className="hm-chip d-only">{t('aResume')}</span>
            <span className="hm-chip m-only">{t('aResumeShort')}</span>
            <p className="hm-code" dir="auto"><bdi>{subjects.nameOf(next.subjectId)}</bdi>{nthNo > 0 && nth.length > 0 && <> · <bdi dir="ltr">{nthNo}/{nth.length}</bdi></>}</p>
            <h2 className="hm-course" dir="auto">{subjects.nameOf(next.subjectId)}</h2>
            <p className="hm-lecture" dir="auto">{t('aLectureN').replace('{n}', String(nthNo || ''))} · {next.title}</p>
              <div className="hm-progress">
                <bdi dir="ltr" className="hm-time">{last ? `${clock(position)} / ${clock(last.dur)}` : '0%'}</bdi>
                <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={last ? Math.round((position / last.dur) * 100) : 0} aria-label={t('progress')}><i style={{ inlineSize: `${last ? (position / last.dur) * 100 : 0}%` }} /></span>
              </div>
            <div className="hm-hero-actions">
              <Link className="hm-go" to={`/subjects/${next.subjectId}/items/${next.id}`}>
                <NIcon name="play" size={18} aria-hidden /><span className="d-only">{t(last ? 'aContinueLecture' : 'aStartLecture')}</span><span className="m-only">{t(last ? 'aWatchOn' : 'aStartLecture')}</span>
              </Link>
              <Link className="hm-ghost d-only" to={`/subjects/${next.subjectId}`}>{t('aCourseContent')}</Link>
              {last && <span className="hm-left d-only">{t('aMinLeft').replace('{n}', String(Math.max(1, Math.ceil((last.dur - position) / 60))))}</span>}
            </div>
          </section>
        )}
        <div className="hm-stats d-only">
          <h2>{lang === 'ar' ? 'ملخص اليوم' : 'Today’s summary'}</h2>
          {rules3 && !planner.loading && !planner.error && (
            <div className="hm-card hm-hours"><span className="hm-ico"><NIcon name="clock" size={22} aria-hidden /></span><div><b dir="ltr">{hm(minutesToday)}</b><span>{t('aHoursToday')}</span></div></div>
          )}
          {!waiting && dueToday.length > 0 && (
            <div className="hm-card hm-ring">
              <div><b>{t('aTasksDoneToday')}</b><span>{t(left === 0 ? 'aLeft0' : left === 1 ? 'aLeft1' : left === 2 ? 'aLeft2' : 'aLeftN').replace('{n}', String(left))}</span></div>
              <div className="hm-gauge" role="img" aria-label={`${dueDone}/${dueToday.length}`} style={{ '--p': `${(dueDone / dueToday.length) * 100}%` } as React.CSSProperties}><bdi dir="ltr">{dueDone}/{dueToday.length}</bdi></div>
            </div>
          )}
          {rules3 && !planner.loading && !planner.error && (
            <Link to="/study" className="hm-card hm-streak"><div><b>{streak > 0 ? t(streakKey(streak)).replace('{n}', String(streak)) : t('aStreakStart')}</b><span>{t(streak > 0 && planner.met(now) ? 'aStreakMet' : streak > 0 ? 'aStreakKeep' : 'aStreakKeep')}</span></div><span className="hm-ico"><NIcon name="bolt" size={26} aria-hidden /></span></Link>
          )}
        </div>
        <div className="hm-kpis m-only">
          {!waiting && <div className="hm-kpi"><span className="hm-ico"><NIcon name="task" size={22} aria-hidden /></span><b>{weekTasks}</b><span>{t('aKpiWeekTasks')}</span></div>}
          {rules3 && !planner.loading && !planner.error && <div className="hm-kpi"><span className="hm-ico"><NIcon name="bolt" size={22} aria-hidden /></span><b>{streak}</b><span>{t('aKpiStreak')}</span></div>}
        </div>
      </div>

      <div className="hm-mid">
        {panel('hm-schedule', <>
          <PanelHead title={t('aTodaySchedule')} to="/calendar" more={t('aViewWeek')} />
          <Status loading={rules3 && planner.loading} error={planner.error} />
          {!planner.loading && !planner.error && !schedule.length && <p className="hm-empty">{t('aSchedNone')}</p>}
          <ul>{schedule.slice(0, 4).map((r) => (
            <li key={r.key}><Link to={r.to} className={`hm-row tone-${r.tone}`}>
              <span className="hm-tile"><NIcon name={r.icon} size={22} aria-hidden /></span>
              <span className="hm-main"><strong dir="auto">{r.title}</strong><span>{r.sub}</span></span>
              <span className="hm-tag blue">{r.tag}</span>
            </Link></li>
          ))}</ul>
        </>)}
        {panel('hm-tasks', <>
          <PanelHead title={t('aTasksWaiting')} short={t('aSoonTasks')} to="/tasks" more={t('aAllTasks')} moreShort={t('aAll')} />
          <Status loading={waiting} error={tasks.error} />
          {!waiting && !tasks.error && !shownTasks.length && <p className="hm-empty">{t('aTasksNone')}</p>}
          <ul>{shownTasks.map((x) => {
            const done = isDone(x);
            const tag = taskTag(x);
            const tick = !x.review && !x.cancelled;
            return (
              <li key={x.id} className={`hm-row hm-task${done ? ' is-done' : ''}`}>
                {tick ? <button type="button" className="hm-check" role="checkbox" aria-checked={done} aria-label={`${t('markDone')}: ${x.title}`} onClick={() => run(() => setStatus(x, response(x.id), 'done'))}>{done && <NIcon name="check" size={16} aria-hidden />}</button> : <span className="hm-check is-link" aria-hidden />}
                <Link to={taskPath(x)} className="hm-main"><strong dir="auto">{x.title}</strong><span>{done ? t('aDoneTag') : <>{subjects.nameOf(x.subjectId)} · <bdi>{formatDate(x.dueDate, lang)}</bdi></>}</span></Link>
                {!done && <span className={`hm-tag ${tag.cls}`}>{tag.text}</span>}
              </li>
            );
          })}</ul>
        </>)}
        {panel('hm-quizzes', <>
          <PanelHead title={t('aQuizzesUpcoming')} short={t('aNextQuiz')} to="/quizzes" more={t('aAllQuizzes')} moreShort={t('aAll')} />
          <Status loading={quizzes.loading} error={quizzes.error} />
          {!quizzes.loading && !quizzes.error && !upcomingQuizzes.length && <p className="hm-empty">{t('aQuizzesNone')}</p>}
          <ul>{upcomingQuizzes.slice(0, 3).map((q, i) => {
            const soon = windowState(q, stamp) === 'soon';
            const day = q.opensAt ? toKey(new Date(q.opensAt)) : '';
            const meta = [day && weekday(day, lang), q.duration ? `${q.duration} ${t('minutes')}` : '', (q.count ?? q.questions.length) ? `${q.count ?? q.questions.length} ${t('questions')}` : ''].filter(Boolean).slice(0, 2).join(' · ');
            return (
              <li key={q.id} className={i ? 'm-hide' : ''}><Link to={`/quizzes/${q.id}`} className="hm-row">
                <span className="hm-tile dark"><NIcon name="quiz" size={22} aria-hidden /></span>
                <span className="hm-main"><strong dir="auto">{q.title}</strong><span>{meta || subjects.nameOf(q.subjectId)}</span></span>
                <span className={`hm-tag ${soon ? 'warn' : 'blue'}`}>{soon && day ? relativeDay(day, now, lang) : t('aQuizOpen')}</span>
              </Link></li>
            );
          })}</ul>
          {practice && <Link to={`/quizzes/${practice.id}`} className="hm-outline d-only">{t('aPracticeQuiz')}</Link>}
        </>)}
      </div>

      <div className="hm-bot">
        {rules3 && panel('hm-week', <>
          <div className="hm-panel-head"><h2>{t('aWeekHours')}</h2><span className="hm-tag soft" dir="auto"><bdi>{Math.round((weekTotal / 60) * 10) / 10}</bdi> {t('aHourUnit')}</span></div>
          <Status loading={planner.loading} error={planner.error} />
          {!planner.loading && !planner.error && (weekTotal === 0
            ? <p className="hm-empty">{t('aWeekEmpty')}</p>
            : <ol className="hm-bars">{week.map((d, i) => (
              <li key={d} className={d === now ? 'is-today' : ''} title={`${weekday(d, lang)}: ${hm(weekMinutes[i])}`}>
                <span className="hm-bar" style={{ blockSize: `${Math.max(5, (weekMinutes[i] / peak) * 100)}%` }} />
                <span className="hm-day"><span className="d-only">{weekday(d, lang)}</span><span className="m-only">{weekday(d, lang, 'short')}</span></span>
              </li>))}</ol>)}
        </>)}
        <div className="hm-side">
          {aiOn && (
            <section className="hm-ask">
              <h2><NibrasIcon size={26} /><span>{t('aiAsk')}</span></h2>
              <p dir="auto">{next ? t('aNibrasPrompt').replace('{title}', next.title) : t('aNibrasGeneric')}</p>
              <Link to="/assistant" className="hm-go small">{t('aStartChat')}</Link>
            </section>
          )}
          {pinned && (
            <Link to={`/announcements#${pinned.id}`} className="hm-panel hm-notice">
              <span className="hm-notice-top"><span className={`hm-pin${pinned.pinned ? '' : ' plain'}`}>{t(pinned.pinned ? 'aPinned' : 'aNotice')}</span><time>{ago(pinned.createdAt)}</time></span>
              <strong dir="auto">{pinned.title}</strong>
              {pinned.body && <span className="hm-body" dir="auto">{pinned.body}</span>}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
