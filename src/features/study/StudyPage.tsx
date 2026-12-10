import { Plus } from '../../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import type { StudySession } from '../../data/types';
import { today } from '../../lib/dates';
import { Empty, PageHead, Status } from '../../ui/kit';
import AskAiButton from '../ai/AskAi';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { usePlanner } from '../planner/usePlanner';
import { GoalsCard, StreakCard } from './DayPanel';
import PlanView from './PlanView';
import SessionForm from './SessionForm';
import SessionList from './SessionList';
import TimerCard from './TimerCard';
import WeeklyGoals from './WeeklyGoals';
import StudyRooms from './StudyRooms';
import RoomPage from './RoomPage';
import { useActiveRoom } from './activeRoom';

export default function StudyPage() {
  const { t } = usePrefs();
  const room = useActiveRoom();
  const { rules12 } = useSession();
  const planner = usePlanner();
  const [params, setParams] = useSearchParams();
  const plan = params.get('tab') === 'plan';
  const [form, setForm] = useState<{ session?: StudySession; date?: string } | null>(null);
  const now = today();
  const todays = planner.sessions.filter((s) => s.date === now);
  const open = (session: StudySession) => setForm({ session });
  const data = (content: () => ReactNode) => (
    <NeedsRules>
      {planner.loading || planner.error ? <Status loading={planner.loading} error={planner.error} /> : content()}
    </NeedsRules>
  );
  // داخل غرفة: الصفحة كلها للغرفة
  if (room && rules12) return <RoomPage key={room} id={room} />;
  return (
    <>
      <PageHead title={t('study')} />
      <div className="segmented view-switch" role="group" aria-label={t('studyViews')}>
        <button aria-pressed={!plan} onClick={() => setParams({}, { replace: true })}>{t('viewToday')}</button>
        <button aria-pressed={plan} onClick={() => setParams({ tab: 'plan' }, { replace: true })}>{t('viewPlan')}</button>
      </div>
      <AskAiButton small={false} label={t('aiAsk')} suggestions={['aiStudyPlan', 'aiQuizMe', 'aiExplain']} context={`صفحة المذاكرة (${plan ? 'الخطة' : 'اليوم'}): جلسات اليوم ${todays.length}`} about={t('study')} />
      {plan ? data(() => <PlanView sessions={planner.sessions} onOpen={open} onAdd={(date) => setForm({ date })} />) : (
        <div className="split cols">
          <div>
            <TimerCard />
            <StudyRooms />
            {data(() => (
              <section className="group">
                <div className="group-head">
                  <h2>{t('todaySessions')}</h2>
                  <button type="button" className="text-btn" onClick={() => setForm({})}><Plus size={18} aria-hidden />{t('addSession')}</button>
                </div>
                {todays.length ? <SessionList sessions={todays} onOpen={open} /> : <Empty title={t('noSessions')}><span>{t('noSessionsHint')}</span></Empty>}
              </section>
            ))}
          </div>
          <div>{data(() => <><StreakCard planner={planner} /><GoalsCard planner={planner} /><WeeklyGoals sessions={planner.sessions} /></>)}</div>
        </div>
      )}
      {form && <SessionForm session={form.session} preset={form.date ? { date: form.date } : undefined} onClose={() => setForm(null)} />}
    </>
  );
}
