import { NIcon } from '../../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { StudySession } from '../../data/types';
import { addDays, today, weekday } from '../../lib/dates';
import type { Key } from '../../lib/i18n';
import { weekStart } from '../../lib/planner';
import { Empty, PageHead, Status } from '../../ui/kit';
import AskAiButton from '../ai/AskAi';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { usePlanner, type Planner } from '../planner/usePlanner';
import { GoalsCard, StreakCard } from './DayPanel';
import PlanView from './PlanView';
import SessionForm from './SessionForm';
import SessionList from './SessionList';
import TimerCard from './TimerCard';
import WeeklyGoals from './WeeklyGoals';
import StudyRooms, { RoomsTab } from './StudyRooms';

type Tab = 'today' | 'plan' | 'goals' | 'rooms';
const tabs: [Tab, Key][] = [['today', 'viewToday'], ['plan', 'viewPlan'], ['goals', 'dStGoals'], ['rooms', 'dStRooms']];
/** «س:دد» من الدقائق */
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

/** أعمدة الأسبوع: دقائق المذاكرة لكل يوم، واليوم الحالي بلون الفعل. */
function WeekChart({ planner }: { planner: Planner }) {
  const { t, lang } = usePrefs();
  const now = today();
  const first = weekStart(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const max = Math.max(1, ...days.map((d) => planner.minutes[d] ?? 0));
  return (
    <section className="st-card st-week">
      <h2>{t('dStWeekChart')}</h2>
      <ol>{days.map((d) => {
        const m = planner.minutes[d] ?? 0;
        return (
          <li key={d} className={d === now ? 'is-now' : ''}>
            <span className="st-col" style={{ blockSize: `${Math.max(6, (m / max) * 100)}%` }} role="img" aria-label={`${weekday(d, lang)}: ${m} ${t('minutes')}`} />
            <span className="st-day" aria-hidden="true">{weekday(d, lang, 'short').replace(/^ال/, '').slice(0, lang === 'ar' ? 1 : 3)}</span>
          </li>
        );
      })}</ol>
    </section>
  );
}

export default function StudyPage() {
  const { t } = usePrefs();
  const planner = usePlanner();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = tabs.find(([k]) => k === raw)?.[0] ?? 'today';
  const [form, setForm] = useState<{ session?: StudySession; date?: string } | null>(null);
  const now = today();
  const todays = planner.sessions.filter((s) => s.date === now);
  const open = (session: StudySession) => setForm({ session });
  const data = (content: () => ReactNode) => (
    <NeedsRules>
      {planner.loading || planner.error ? <Status loading={planner.loading} error={planner.error} /> : content()}
    </NeedsRules>
  );
  const rooms = tab === 'rooms';
  return (
    <>
      <PageHead title={t(rooms ? 'dRmTitle' : 'study')}><p>{t(rooms ? 'dRmSub' : 'dStSub')}</p></PageHead>
      <div className="qz-bar">
        <nav className="tabline" aria-label={t('dStTabs')}>
          {tabs.map(([k, key]) => <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setParams(k === 'today' ? {} : { tab: k }, { replace: true })}>{t(key)}</button>)}
        </nav>
        <div className="qz-bar-tools">
          <AskAiButton small={false} label={t('aiAsk')} suggestions={['aiStudyPlan', 'aiQuizMe', 'aiExplain']} context={`صفحة المذاكرة (${tab}): جلسات اليوم ${todays.length}`} about={t('study')} />
        </div>
      </div>
      {tab === 'plan' && data(() => <PlanView sessions={planner.sessions} onOpen={open} onAdd={(date) => setForm({ date })} />)}
      {tab === 'rooms' && <RoomsTab />}
      {tab === 'goals' && data(() => (
        <div className="st-cols">
          <div className="st-main"><GoalsCard planner={planner} /><StreakCard planner={planner} /></div>
          <aside className="st-side"><WeeklyGoals sessions={planner.sessions} /></aside>
        </div>
      ))}
      {tab === 'today' && (
        <div className="st-cols">
          <div className="st-main">
            <TimerCard />
            {data(() => (
              <section className="st-card st-today">
                <header>
                  <h2>{t('todaySessions')}</h2>
                  {(planner.minutes[now] ?? 0) > 0 && <span className="tag st-count">{t('dStHour')} <bdi dir="ltr">{hm(planner.minutes[now] ?? 0)}</bdi></span>}
                </header>
                {todays.length ? <SessionList sessions={todays} onOpen={open} /> : <Empty title={t('noSessions')}><span>{t('noSessionsHint')}</span></Empty>}
                <button type="button" className="btn st-log" onClick={() => setForm({})}><NIcon name="plus" size={18} aria-hidden />{t('dStLog')}</button>
              </section>
            ))}
          </div>
          <aside className="st-side">
            {data(() => <WeeklyGoals sessions={planner.sessions} />)}
            <StudyRooms />
            {data(() => <WeekChart planner={planner} />)}
          </aside>
        </div>
      )}
      {form && <SessionForm session={form.session} preset={form.date ? { date: form.date } : undefined} onClose={() => setForm(null)} />}
    </>
  );
}
