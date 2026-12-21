import { Flag } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Report } from '../../data/types';
import { activityCounts } from '../../lib/members';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { agoLabel } from '../cards/labels';
import { useChatReports } from '../chat/ChatReports';
import { Figures } from '../stats/parts';
import { useSubjects } from '../useSubjects';
import type { AdminTab } from './AdminPage';
import JoinRequests from './JoinRequests';
import Permissions from './Permissions';
import RecentActions from './RecentActions';
import type { Directory } from './useDirectory';

export default function Overview({ directory, open, reportCount }: { directory: Directory; open(tab: AdminTab, show?: string): void; reportCount: number }) {
  const { isAdmin, rules9 } = useSession();
  const { t } = usePrefs();
  if (directory.loading || directory.error) return <Status loading={directory.loading} error={directory.error} />;
  const active = directory.entries.filter((x) => x.status === 'active').length;
  const today = activityCounts(directory.entries, Date.now()).day;
  return (
    <>
      <Figures items={[
        [t('fMembersIn'), directory.entries.length],
        [t('fPendingNow'), directory.waiting, directory.waiting > 0],
        [t(rules9 ? 'fActiveToday' : 'stActive'), rules9 ? today : active],
        [t('fOpenReports'), reportCount],
      ]} />
      <div className="ad-grid">
        <JoinRequests directory={directory} open={open} />
        <div className="ad-side">
          <Permissions directory={directory} />
          <OpenReports open={open} />
        </div>
      </div>
      {isAdmin && <RecentActions open={open} />}
    </>
  );
}

/** أحدث البلاغات المفتوحة (محاضرات ثم رسائل) بنقرة إلى تبويب البلاغات. */
function OpenReports({ open }: { open(tab: AdminTab): void }) {
  const { can } = useSession();
  const { t } = usePrefs();
  const subjects = useSubjects();
  const lecture = useCollection<Report>(can('content') ? 'reports' : null, { orderBy: ['createdAt', 'desc'], limit: 20 });
  const chat = useChatReports();
  if (!can('content') && !can('chat')) return null;
  const rows = [
    ...lecture.data.filter((r) => can('content', r.subjectId)).map((r) => ({ id: `l${r.id}`, title: r.text, who: r.name, at: r.createdAt, where: subjects.nameOf(r.subjectId) })),
    ...chat.data.map((r) => ({ id: `c${r.id}`, title: r.text || r.reason, who: r.authorName, at: r.createdAt, where: '' })),
  ].sort((a, b) => b.at - a.at).slice(0, 3);
  return (
    <section className="f-panel">
      <h2>{t('fOpenReports')}</h2>
      {lecture.loading || chat.loading ? <Status loading /> : !rows.length ? <p className="muted">{t('noReports')}</p> : (
        <ul className="ad-reports">{rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => open('reports')}>
              <span className="f-ico is-red"><Flag size={20} aria-hidden /></span>
              <span><strong dir="auto">{r.title}</strong><small>{t('fFrom')} <bdi>{r.who}</bdi>{r.where && <> · {r.where}</>} · {agoLabel(t, r.at)}</small></span>
            </button>
          </li>
        ))}</ul>
      )}
      {rows.length > 0 && <Link className="text-btn" to="/admin?tab=reports">{t('fAllReports')}</Link>}
    </section>
  );
}
