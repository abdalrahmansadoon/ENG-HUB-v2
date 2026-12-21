import ErrorLog from '../errors/ErrorLog';
import { useSearchParams } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Report } from '../../data/types';
import { useChatReports } from '../chat/ChatReports';
import { aiConfigured } from '../../lib/ai';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ActivityLog from './ActivityLog';
import AiAdmin from './AiAdmin';
import Members from './Members';
import Overview from './Overview';
import Reports from './Reports';
import Site from './Site';
import { useDirectory } from './useDirectory';

const tabKeys = { overview: 'overview', members: 'tabMembers', requests: 'joinRequests', reports: 'tabReports', ai: 'tabAi', log: 'tabLog', site: 'tabSite' } as const;
export type AdminTab = keyof typeof tabKeys;

export default function AdminPage() {
  const { isAdmin, can, rules6, rules6Old } = useSession();
  const { t } = usePrefs();
  const title = <PageHead title={t('adminPage')}><p>{t('fAdminSub')}</p></PageHead>;
  if (!can('members')) return <>{title}<Empty title={t('errPermission')} /></>;
  if (!rules6) return <>{title}{rules6Old ? <p className="notice">{t(isAdmin ? 'rules6Admin' : 'errPermission')}</p> : <Status loading />}</>;
  return <Panel />;
}

function Panel() {
  const { isAdmin, can } = useSession();
  const { t } = usePrefs();
  const [params, setParams] = useSearchParams();
  const directory = useDirectory();
  const lectureReports = useCollection<Report>(can('content') ? 'reports' : null);
  const chatReports = useChatReports();
  const reportCount = lectureReports.data.filter((r) => can('content', r.subjectId)).length + chatReports.data.length;
  const tabs = (Object.keys(tabKeys) as AdminTab[]).filter((x) => (x === 'reports' ? can('content') || can('chat') : x === 'log' ? isAdmin : x === 'ai' ? aiConfigured : true));
  // «طلبات الانضمام» هي تبويب الأعضاء بمرشح المنتظرين
  const pending = params.get('tab') === 'members' && params.get('show') === 'pending';
  const current = params.get('tab') as AdminTab | null;
  const tab: AdminTab = pending ? 'requests' : tabs.find((x) => x === current && x !== 'requests') ?? 'overview';
  const open = (next: AdminTab, filter?: string) => setParams(next === 'overview' ? {} : next === 'requests' ? { tab: 'members', show: 'pending' } : { tab: next, ...(filter ? { show: filter } : {}) }, { replace: true });
  const count = (x: AdminTab) => (x === 'requests' ? directory.waiting : x === 'reports' ? reportCount : 0);
  return (
    <>
      <PageHead title={t('adminPage')}><p>{t('fAdminSub')}</p></PageHead>
      <nav className="f-tabs admin-tabs" aria-label={t('section')}>
        {tabs.map((x) => (
          <button key={x} type="button" aria-current={tab === x ? 'page' : undefined} onClick={() => open(x)}>
            {t(tabKeys[x])}{count(x) > 0 && <> · <bdi>{count(x)}</bdi></>}
          </button>
        ))}
      </nav>
      {tab === 'overview' && <Overview directory={directory} open={open} reportCount={reportCount} />}
      {tab === 'site' && <Site />}
      {(tab === 'members' || tab === 'requests') && <Members directory={directory} />}
      {tab === 'reports' && <Reports />}
      {tab === 'ai' && <AiAdmin directory={directory} />}
      {tab === 'log' && <><ActivityLog /><ErrorLog /></>}
    </>
  );
}
