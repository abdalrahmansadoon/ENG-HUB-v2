import { NIcon } from '../../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { StudySession } from '../../data/types';
import { addDays, today, weekday } from '../../lib/dates';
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
import { RoomsTab } from './StudyRooms';

type Tab = 'today' | 'plan' | 'goals' | 'rooms';
const tabs: [Tab, 'viewToday' | 'viewPlan' | 'dStGoals'][] = [['today', 'viewToday'], ['plan', 'viewPlan'], ['goals', 'dStGoals']];

/** أعمدة الأسبوع: ساعات المذاكرة لكل يوم، واليوم الحالي بالأزرق الممتلئ. */
function WeekChart({ planner }: { planner: Planner }) {
  const { t, lang } = usePrefs();
  const now = today();
  const first = weekStart(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const max = Math.max(1, ...days.map((d) => planner.minutes[d] ?? 0));
  return (
    <section className="card g2-week">
      <div className="card-head"><h2><NIcon name="chart-bar" size={20} className="ico" aria-hidden />{t('g2WeekHours')}</h2></div>
      <ol>{days.map((d) => {
        const m = planner.minutes[d] ?? 0;
        return (
          <li key={d} className={d === now ? 'is-now' : ''}>
            <span className="g2-col" style={{ blockSize: `${Math.max(8, (m / max) * 100)}%` }} role="img" aria-label={`${weekday(d, lang)}: ${m} ${t('minutes')}`} />
            <span className="g2-day" aria-hidden="true">{weekday(d, lang, 'short').replace(/^ال/, '').slice(0, 3)}</span>
          </li>
        );
      })}</ol>
    </section>
  );
}

export default function StudyPage() {
  const { t } = usePrefs();
  const planner = usePlanner();
  const [params] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'rooms' ? 'rooms' : tabs.find(([k]) => k === raw)?.[0] ?? 'today';
  const [form, setForm] = useState<{ session?: StudySession; date?: string } | null>(null);
  const now = today();
  const todays = planner.sessions.filter((s) => s.date === now);
  const open = (session: StudySession) => setForm({ session });
  const data = (content: () => ReactNode) => (
    <NeedsRules>
      {planner.loading || planner.error ? <Status loading={planner.loading} error={planner.error} /> : content()}
    </NeedsRules>
  );
  if (tab === 'rooms') return <RoomsTab />;
  return (
    <div className="g2-page g2-study">
      <PageHead title={t('study')} sub={t('g2StudySub')}>
        <Link to="/study?tab=rooms" className="btn primary"><NIcon name="users" size={18} aria-hidden />{t('dRmTitle')}</Link>
      </PageHead>
      {tab !== 'today' && (
        <div className="g2-bar">
          <nav className="tabs g2-tabs" aria-label={t('dStTabs')}>
            {tabs.map(([k, key]) => <Link key={k} to={k === 'today' ? '/study' : `/study?tab=${k}`} className={tab === k ? 'is-active' : ''} aria-current={tab === k ? 'page' : undefined}>{t(key)}</Link>)}
          </nav>
        </div>
      )}
      {tab === 'plan' && data(() => <PlanView sessions={planner.sessions} onOpen={open} onAdd={(date) => setForm({ date })} />)}
      {tab === 'goals' && data(() => (
        <div className="g2-cols">
          <div className="g2-stack"><GoalsCard planner={planner} /><StreakCard planner={planner} /></div>
          <aside className="g2-stack"><WeeklyGoals sessions={planner.sessions} /></aside>
        </div>
      ))}
      {tab === 'today' && (
        <div className="g2-cols">
          <div className="g2-stack">
            <TimerCard />
            {data(() => <WeekChart planner={planner} />)}
          </div>
          <aside className="g2-stack">
            {data(() => (
              <section className="card g2-today">
                <div className="card-head">
                  <h2><NIcon name="clock" size={20} className="ico" aria-hidden />{t('todaySessions')}</h2>
                  <button type="button" className="icon-btn plain" aria-label={t('dStLog')} title={t('dStLog')} onClick={() => setForm({})}><NIcon name="plus" size={18} aria-hidden /></button>
                </div>
                {todays.length ? <SessionList sessions={todays} onOpen={open} /> : <Empty title={t('noSessions')}><span>{t('noSessionsHint')}</span></Empty>}
              </section>
            ))}
            {data(() => <WeeklyGoals sessions={planner.sessions} compact />)}
          </aside>
        </div>
      )}
      {tab === 'today' && <div className="g2-ask"><AskAiButton small={false} label={t('aiAsk')} suggestions={['aiStudyPlan', 'aiQuizMe', 'aiExplain']} context={`صفحة المذاكرة: جلسات اليوم ${todays.length}`} about={t('study')} /></div>}
      {form && <SessionForm session={form.session} preset={form.date ? { date: form.date } : undefined} onClose={() => setForm(null)} />}
    </div>
  );
}
