import NibrasIcon from '../../ui/NibrasIcon';
import { NIcon } from '../../ui/brandIcons';
import { Link, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../../Layout';
import { aiConfigured } from '../../lib/ai';
import { useAiSettings } from '../ai/useAiSettings';
import { useCollection, useSession } from '../../data/context';
import type { Item, Progress, Task } from '../../data/types';
import { formatClock, formatDate, relativeDay, startOfDay, today, weekday } from '../../lib/dates';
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
  const week = weekDays(now);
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

  const progressPct = last ? Math.round(position / last.dur * 100) : 0;
  const heading = (title: string, icon: string, to?: string, label?: string) => (
    <div className="panel-head"><h3><NIcon name={icon} size={20} aria-hidden />{title}</h3>
      {to && <Link className="panel-link" to={to}>{label}</Link>}
    </div>
  );
  return (
    <div className="dashboard">
      <header className="intro">
        <div><p className="kicker">{lang === 'ar' ? 'مساحة الطالب / الرئيسية' : 'Student workspace / Home'}</p><h1>{t(hour < 12 ? 'aGreetMorning' : 'aGreetEvening')} <bdi>{first}</bdi></h1>
          <p className="sub">{t('aClassLine')} · {t(termKey)}</p></div>
        <span className="date"><NIcon name="calendar" size={18} aria-hidden />{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span>
      </header>
      <PushPrompt />
      <div className="feature-grid">
        {next && <section className="feature">
          <div className="feature-over"><NIcon name="play" size={19} aria-hidden />{t('aResume')}</div>
          <div><h2>{subjects.nameOf(next.subjectId)}</h2>
            <p>{t('aLectureN').replace('{n}', String(nthNo || ''))} · {next.title}</p></div>
          <div className="feature-bottom">
            <Link className="btn white" to={`/subjects/${next.subjectId}/items/${next.id}`}><NIcon name="play" size={18} aria-hidden />{t(last ? 'aContinueLecture' : 'aStartLecture')}</Link>
            <div className="progress-box"><div className="progress-label"><span>{t('progress')}</span><b dir="ltr">{progressPct}%</b></div>
              <div className="progress" role="progressbar" aria-label={t('progress')} aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progressPct}%` }} /></div></div>
          </div>
        </section>}
        <section className="panel snapshot">
          {heading(lang === 'ar' ? 'ملخص اليوم' : 'Today’s summary', 'chart-bar')}
          {rules3 && !planner.loading && !planner.error && <div className="snap"><span className="glyph cyan"><NIcon name="clock" size={22} /></span><div><b className="metric">{hm(minutesToday)}</b><p className="sm muted">{t('aHoursToday')}</p></div></div>}
          {!waiting && dueToday.length > 0 && <div className="snap"><span className="glyph"><NIcon name="task" size={22} /></span><div><b className="metric" dir="ltr">{dueDone} / {dueToday.length}</b><p className="sm muted">{t('aTasksDoneToday')}</p></div></div>}
          {rules3 && !planner.loading && !planner.error && <Link to="/study" className="snap"><span className="glyph amber"><NIcon name="flame" size={22} /></span><div><b className="metric">{streak}</b><p className="sm muted">{streak ? t(streakKey(streak)).replace('{n}', String(streak)) : t('aStreakStart')}</p></div></Link>}
        </section>
      </div>
      <div className="dashboard-columns">
        <div className="stack">
          <section className="panel">
            {heading(t('aTodaySchedule'), 'calendar', '/calendar', t('aViewWeek'))}
            {!planner.loading && !schedule.length && <p className="muted">{t('aSchedNone')}</p>}
            <div className="list">
              {schedule.slice(0, 4).map(r => <Link key={r.key} className="list-row" to={r.to}>
                <span className="rail" /><span className="grow"><strong>{r.title}</strong><small className="muted">{r.sub}</small></span>
                <span className="chip cyan">{r.tag}</span>
              </Link>)}
            </div>
          </section>
          {pinned && <Link className="panel notice" to={`/announcements#${pinned.id}`}>
            <div className="panel-head"><h3><NIcon name="pin" size={20} />{t(pinned.pinned ? 'aPinned' : 'aNotice')}</h3><small className="muted">{ago(pinned.createdAt)}</small></div>
            <h3>{pinned.title}</h3>{pinned.body && <p className="muted">{pinned.body}</p>}
          </Link>}
          <section className="panel">
            {heading(t('aQuizzesUpcoming'), 'quiz', '/quizzes', t('aAllQuizzes'))}
            <Status loading={quizzes.loading} error={quizzes.error} />
            {!quizzes.loading && !upcomingQuizzes.length && <p className="muted">{t('aQuizzesNone')}</p>}
            {upcomingQuizzes.slice(0, 3).map(q => <Link key={q.id} className="list-row" to={`/quizzes/${q.id}`}><span className="glyph"><NIcon name="quiz" /></span><span className="grow"><strong>{q.title}</strong><small className="muted">{subjects.nameOf(q.subjectId)}</small></span><span className="chip">{t('aQuizOpen')}</span></Link>)}
            {practice && <Link className="panel-link" to={`/quizzes/${practice.id}`}>{t('aPracticeQuiz')}</Link>}
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            {heading(t('aTasksWaiting'), 'task', '/tasks', t('aAllTasks'))}
            <Status loading={waiting} error={tasks.error} />
            {!waiting && !shownTasks.length && <p className="muted">{t('aTasksNone')}</p>}
            {shownTasks.map(x => { const done = isDone(x); const tag = taskTag(x); return <div key={x.id} className="list-row">
              {!x.review && !x.cancelled ? <button className="check-box" type="button" role="checkbox" aria-checked={done} aria-label={`${t('markDone')}: ${x.title}`} onClick={() => run(() => setStatus(x, response(x.id), 'done'))}>{done && <NIcon name="check" size={16} />}</button> : <span className="glyph"><NIcon name="task" /></span>}
              <Link className="grow" to={taskPath(x)}><strong>{x.title}</strong><small className="muted">{subjects.nameOf(x.subjectId)} · {formatDate(x.dueDate, lang)}</small></Link>
              {!done && <span className={`chip ${tag.cls === 'bad' ? 'red' : tag.cls === 'warn' ? 'amber' : ''}`}>{tag.text}</span>}
            </div>; })}
          </section>
          {aiOn && <section className="panel assistant-card">
            <div className="panel-head"><h3><NibrasIcon size={28} />{t('aiAsk')}</h3></div>
            <p className="muted">{next ? t('aNibrasPrompt').replace('{title}', next.title) : t('aNibrasGeneric')}</p>
            <Link to="/assistant" className="btn primary">{t('aStartChat')}</Link>
          </section>}
          {rules3 && <section className="panel">
            {heading(t('aWeekHours'), 'chart-bar')}
            <Status loading={planner.loading} error={planner.error} />
            {!planner.loading && !planner.error && (weekTotal === 0 ? <p className="muted">{t('aWeekEmpty')}</p> :
              <ol className="chart">{week.map((d, i) => <li key={d}><i style={{ height: `${Math.max(5, weekMinutes[i] / peak * 100)}%` }} /><small>{weekday(d, lang, 'short')}</small></li>)}</ol>)}
          </section>}
        </div>
      </div>
    </div>
  );
}
