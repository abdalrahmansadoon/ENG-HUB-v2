import AskAiButton from '../ai/AskAi';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import { PageHead } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ClassStats from './ClassStats';
import MyStats from './MyStats';
import { DashboardFor } from './StudentDashboard';

export default function StatsPage() {
  const { isAdmin, user } = useSession();
  const { t } = usePrefs();
  const [params, setParams] = useSearchParams();
  const period = params.get('days') === '30' ? 30 : 7;
  const group = isAdmin && params.get('view') === 'class';
  const go = (days: number, view: boolean) => {
    const next: Record<string, string> = {};
    if (days === 30) next.days = '30';
    if (view) next.view = 'class';
    setParams(next, { replace: true });
  };
  return (
    <>
      <PageHead title={t('stats')}><p>{t('fStatsSub')}</p></PageHead>
      {isAdmin && (
        <nav className="f-tabs no-print" aria-label={t('statsViews')}>
          <button type="button" aria-current={!group ? 'page' : undefined} onClick={() => go(period, false)}>{t('fMyTab')}</button>
          <button type="button" aria-current={group ? 'page' : undefined} onClick={() => go(period, true)}>{t('fClassTab')}</button>
        </nav>
      )}
      <div className="st-toolbar no-print">
        <div className="st-range" role="group" aria-label={t('period')}>
          <button type="button" aria-pressed={period === 7} onClick={() => go(7, group)}>{t('last7')}</button>
          <button type="button" aria-pressed={period === 30} onClick={() => go(30, group)}>{t('last30')}</button>
        </div>
        {!group && <AskAiButton small label={t('aiAsk')} about={t('stats')} suggestions={['aiStatsReview', 'aiStudyPlan']} context={`صفحة إحصائياتي لآخر ${period} يوماً`} />}
      </div>
      <p className="print-only">{t(period === 7 ? 'last7' : 'last30')}</p>
      {group ? <ClassStats period={period} /> : <><MyStats period={period} /><details className="st-since"><summary>{t('dashTitle')}</summary><DashboardFor uid={user.uid} /></details></>}
    </>
  );
}
