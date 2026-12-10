import ErrorLog from '../errors/ErrorLog';
import { useSearchParams } from 'react-router-dom';
import { useSession } from '../../data/context';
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

const tabKeys = { overview: 'overview', site: 'tabSite', members: 'tabMembers', reports: 'tabReports', ai: 'tabAi', log: 'tabLog' } as const;
export type AdminTab = keyof typeof tabKeys;

export default function AdminPage() {
  const { isAdmin, can, rules6, rules6Old } = useSession();
  const { t } = usePrefs();
  const title = <PageHead title={t('adminPage')} />;
  if (!can('members')) return <>{title}<Empty title={t('errPermission')} /></>;
  if (!rules6) return <>{title}{rules6Old ? <p className="notice">{t(isAdmin ? 'rules6Admin' : 'errPermission')}</p> : <Status loading />}</>;
  return <Panel />;
}

function Panel() {
  const { isAdmin, can } = useSession();
  const { t } = usePrefs();
  const [params, setParams] = useSearchParams();
  const directory = useDirectory();
  const tabs = (Object.keys(tabKeys) as AdminTab[]).filter((x) => (x === 'reports' ? can('content') || can('chat') : x === 'log' ? isAdmin : x === 'ai' ? aiConfigured : true));
  const tab = tabs.find((x) => x === params.get('tab')) ?? 'overview';
  const open = (next: AdminTab, filter?: string) => setParams({ ...(next === 'overview' ? {} : { tab: next }), ...(filter ? { show: filter } : {}) }, { replace: true });
  return (
    <>
      <header className="admin-head mat pattern-dark">
        <h1>{t('adminPage')}</h1>
        <nav className="segmented admin-tabs" aria-label={t('section')}>
          {tabs.map((x) => (
            <button key={x} type="button" aria-current={tab === x ? 'page' : undefined} onClick={() => open(x)}>
              {t(tabKeys[x])}{x === 'members' && directory.waiting > 0 && <bdi className="count">{directory.waiting}</bdi>}
            </button>
          ))}
        </nav>
      </header>
      {tab === 'overview' && <Overview directory={directory} open={open} />}
      {tab === 'site' && <Site />}
      {tab === 'members' && <Members directory={directory} />}
      {tab === 'reports' && <Reports />}
      {tab === 'ai' && <AiAdmin directory={directory} />}
      {tab === 'log' && <><ActivityLog /><ErrorLog /></>}
    </>
  );
}
