import AskAiButton from '../ai/AskAi';
import { NIcon, Plus } from '../../ui/brandIcons';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { useFeedback } from '../../ui/feedback';
import { useQuizzes } from '../quizzes/useQuizzes';
import type { StudySession } from '../../data/types';
import { addDays, formatClock, formatDate, formatDay, monthTitle, today, weekday } from '../../lib/dates';
import type { Key } from '../../lib/i18n';
import { AGENDA_DAYS, monthGrid, shiftDate, weekDays, type CalendarView } from '../../lib/planner';
import { Dialog, Empty, Field, Form, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useAnnouncements, kindKeys } from '../announcements/useAnnouncements';
import { useSessions } from '../planner/usePlanner';
import SessionForm from '../study/SessionForm';
import { taskPath } from '../tasks/actions';
import { useResponses } from '../tasks/responses';
import { useTasks } from '../tasks/useTasks';
import { useSubjects } from '../useSubjects';
import { eventsByDay, type CalendarEvent } from './events';

const views: [CalendarView, Key][] = [['month', 'calMonth'], ['week', 'calWeek'], ['day', 'calDay'], ['agenda', 'calAgenda']];
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const kindName: Record<CalendarEvent['kind'], Key> = { task: 'evTask', session: 'evSession', announcement: 'evAnnouncement', quiz: 'cKindQuiz' };

function useEvents() {
  const { user } = useSession();
  const tasks = useTasks();
  const sessions = useSessions();
  const announcements = useAnnouncements();
  const { byTask } = useResponses();
  const quizzes = useQuizzes();
  return {
    days: eventsByDay(tasks.data, sessions.data, announcements.data, (task) => byTask[task.id]?.some((r) => r.id === user.uid && r.status === 'done') ?? false, quizzes.data.filter((q) => q.published)),
    loading: tasks.loading || sessions.loading || announcements.loading,
    error: tasks.error ?? sessions.error ?? announcements.error,
  };
}

const kindTag: Record<CalendarEvent['kind'], string> = { task: 'amber', session: 'green', announcement: 'gray', quiz: 'blue' };

/** أحداث اليوم: الوقت، شريط بلون النوع، العنوان، ووسم النوع. */
function EventList({ events, onOpen }: { events: CalendarEvent[]; onOpen(s: StudySession): void }) {
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  return (
    <ul className="list g2-evlist">
      {events.map((e) => {
        const sub = [e.title ? subjects.nameOf(e.subjectId) : '', e.session ? `${e.session.status === 'done' ? e.session.actual : e.session.planned} ${t('minutes')}` : ''].filter(Boolean).join(' · ');
        const content = (
          <>
            <span className="g2-evtime"><bdi>{e.time ? formatClock(e.time, lang) : '—'}</bdi></span>
            <span className={`g2-evbar ${e.kind}`} aria-hidden="true" />
            <span className="row-main">
              <span className="row-title" dir="auto">{e.title || subjects.nameOf(e.subjectId)}</span>
              {sub && <span className="row-sub" dir="auto">{sub}</span>}
            </span>
            <span className={`tag ${e.done ? 'green' : kindTag[e.kind]}`}>{e.done ? t(e.kind === 'session' ? 'ssDone' : 'done') : t(e.announcement ? kindKeys[e.announcement.kind] : kindName[e.kind])}</span>
          </>
        );
        return (
          <li key={e.key}>
            {e.session ? <button type="button" className="row g2-ev" onClick={() => onOpen(e.session!)}>{content}</button>
              : <Link className="row g2-ev" to={e.task ? taskPath(e.task) : e.quiz ? `/quizzes/${e.quiz.id}` : `/announcements#${e.announcement!.id}`}>{content}</Link>}
          </li>
        );
      })}
    </ul>
  );
}

interface MonthProps { date: string; days: Record<string, CalendarEvent[]>; onPick(day: string): void }

/** شبكة الشهر: الأسهم تنقل بين الأيام. */
function Month({ date, days, onPick }: MonthProps) {
  const { t, lang } = usePrefs();
  const grid = useRef<HTMLDivElement>(null);
  const cells = monthGrid(date);
  const now = today();
  // التركيز يتبع اليوم المختار بعد رسمه.
  const follow = useRef('');
  useEffect(() => {
    if (follow.current !== date) return;
    follow.current = '';
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${date}"]`)?.focus();
  }, [date]);
  const move = (e: KeyboardEvent) => {
    const side = lang === 'ar' ? -1 : 1;
    const step = ({ ArrowRight: side, ArrowLeft: -side, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[e.key];
    if (!step) return;
    e.preventDefault();
    // من اليوم الذي عليه التركيز، فالضغطات السريعة لا تضيع.
    const next = addDays(follow.current || date, step);
    follow.current = next;
    onPick(next);
  };
  return (
    <div className="g2-month">
      <div className="g2-mhead" aria-hidden="true">
        {cells.slice(0, 7).map((d) => <span key={d}>{lang === 'ar' ? weekday(d, lang).replace(/^ال/, '').slice(0, 1) : weekday(d, lang, 'short').slice(0, 2)}</span>)}
      </div>
      <div className="g2-mgrid" ref={grid} onKeyDown={move} role="group" aria-label={monthTitle(date, lang)}>
        {cells.map((day) => {
          const events = days[day] ?? [];
          return (
            <button key={day} type="button" data-day={day} tabIndex={day === date ? 0 : -1} aria-pressed={day === date}
              className={[day.slice(0, 7) !== date.slice(0, 7) && 'is-out', day === now && 'is-now'].filter(Boolean).join(' ') || undefined}
              aria-label={`${formatDay(day, lang)}${events.length ? `، ${t('eventsCount')}: ${events.length}` : ''}`}
              onClick={() => onPick(day)}>
              <b><bdi>{Number(day.slice(8))}</bdi></b>
              {events.length > 0 && <span className="g2-dots" aria-hidden="true">{events.slice(0, 3).map((e) => <i key={e.key} className={e.kind} />)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** إضافة حدث إلى التقويم: عنوان وموعد ووقت اختياري (تُحفظ جلسة مخططة خاصة بصاحبها). */
function QuickAdd({ date, onClose }: { date: string; onClose(): void }) {
  const { t } = usePrefs();
  const store = useStore();
  const { user } = useSession();
  const { run } = useFeedback();
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(date);
  const [time, setTime] = useState('');
  return (
    <Dialog title={t('dClAdd')} onClose={onClose}>
      <Form submitLabel={t('dClSave')} disabled={!title.trim()} onSubmit={async () => {
        if (await run(() => store.set(`users/${user.uid}/sessions/${store.newId()}`, { subjectId: '', taskId: '', date: day, start: time, planned: 45, actual: 0, goal: title.trim().slice(0, 200), notes: '', status: 'planned', createdAt: NOW }), 'saved')) onClose();
      }}>
        <Field label={t('dClTitlePh')}><input required maxLength={200} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="two">
          <Field label={t('dClWhen')}><input type="date" required value={day} onChange={(e) => setDay(e.target.value)} /></Field>
          <Field label={t('dClTime')}><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
        </div>
      </Form>
    </Dialog>
  );
}

export default function CalendarPage() {
  const { rules3 } = useSession();
  const { t, lang } = usePrefs();
  const [params, setParams] = useSearchParams();
  const now = today();
  const view = views.find(([v]) => v === params.get('view'))?.[0] ?? 'month';
  const raw = params.get('date');
  const date = isDate(raw) ? raw : now;
  const go = (nextView: CalendarView, nextDate: string) => {
    const next: Record<string, string> = {};
    if (nextView !== 'month') next.view = nextView;
    if (nextDate !== now) next.date = nextDate;
    setParams(next, { replace: true });
  };
  const { days, loading, error } = useEvents();
  const [form, setForm] = useState<{ session?: StudySession; date?: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const open = (session: StudySession) => setForm({ session });
  const week = weekDays(date);
  const title = view === 'month' ? monthTitle(date, lang)
    : view === 'day' ? formatDay(date, lang)
    : `${formatDate(view === 'week' ? week[0] : date, lang)} – ${formatDate(view === 'week' ? week[6] : addDays(date, AGENDA_DAYS - 1), lang)}`;
  const agenda = Array.from({ length: AGENDA_DAYS }, (_, i) => addDays(date, i)).filter((d) => days[d]?.length);
  const oldest = view === 'month' ? `${date.slice(0, 7)}-01` : view === 'week' ? week[0] : date;
  const dayBlock = (day: string, heading: boolean) => (
    <section key={day} className="g2-dayblock" data-today={day === now || undefined}>
      {heading && <h3>{formatDay(day, lang)}</h3>}
      {days[day]?.length ? <EventList events={days[day]} onOpen={open} /> : <Empty title={t('noEvents')} />}
    </section>
  );
  return (
    <div className="g2-page g2-cal">
      <PageHead title={t('calendar')} sub={t('g2CalSub')}>
        {rules3 && <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />{t('g2AddEvent')}</button>}
      </PageHead>
      <Status loading={loading} error={error} />
      {oldest < addDays(now, -30) && <p className="muted">{t('olderTasksHidden')}</p>}
      {!loading && !error && (
        <>
          <div className="g2-cols">
            <section className="card g2-calcard" aria-label={t('calendar')}>
              <div className="card-head g2-calhead">
                <h2 aria-live="polite"><NIcon name="calendar" size={20} className="ico" aria-hidden />{title}</h2>
                <div className="g2-calnav">
                  <button type="button" className="btn small" onClick={() => go(view, shiftDate(view, date, -1))}>{t('previous')}</button>
                  <button type="button" className="btn small" onClick={() => go(view, shiftDate(view, date, 1))}>{t('nextPeriod')}</button>
                  {date !== now && <button type="button" className="btn small" onClick={() => go(view, now)}>{t('goToday')}</button>}
                </div>
              </div>
              <div className="tabs g2-views" role="group" aria-label={t('calendarViews')}>
                {views.map(([v, key]) => <button key={v} type="button" aria-pressed={view === v} className={view === v ? 'is-active' : ''} onClick={() => go(v, date)}>{t(key)}</button>)}
              </div>
              {view === 'month' ? <Month date={date} days={days} onPick={(d) => go('month', d)} />
                : view === 'week' ? <div className="g2-weekcols">{week.map((day) => (
                  <section key={day} className="g2-dayblock" data-today={day === now || undefined}>
                    <h3><button type="button" className="text-btn" onClick={() => go('day', day)}>{formatDay(day, lang)}</button></h3>
                    {days[day]?.length ? <EventList events={days[day]} onOpen={open} /> : <p className="muted">{t('freeDay')}</p>}
                  </section>
                ))}</div>
                : view === 'day' ? dayBlock(date, false)
                : agenda.length ? <div className="g2-agenda">{agenda.map((d) => dayBlock(d, true))}</div> : <Empty title={t('noAgenda')} />}
            </section>
            <aside className="g2-stack">
              <section className="card g2-dayside">
                <div className="card-head"><h2><NIcon name="clock" size={20} className="ico" aria-hidden />{t('g2EventsOf')} {formatDay(date, lang)}</h2></div>
                {days[date]?.length ? <EventList events={days[date]} onOpen={open} /> : <p className="muted">{t('dClNoEv')}</p>}
              </section>
            </aside>
          </div>
          <div className="g2-ask"><AskAiButton small={false} label={t('aiAsk')} about={t('calendar')} suggestions={['aiCalendarPlan', 'aiStudyPlan']} context={`صفحة التقويم، العرض: ${view}، التاريخ: ${date}`} /></div>
        </>
      )}
      {adding && <QuickAdd date={date} onClose={() => setAdding(false)} />}
      {form && <SessionForm session={form.session} preset={form.date ? { date: form.date } : undefined} onClose={() => setForm(null)} />}
    </div>
  );
}
