import { BookOpen, ClipboardList, FolderOpen, ListChecks, Megaphone, MessagesSquare, type LucideIcon } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useCollection, useSession } from '../../data/context';
import type { Announcement, Item, Quiz, Room, Subject, Task } from '../../data/types';
import type { Key } from '../../lib/i18n';
import type { Perm } from '../../data/types';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useChatReports } from '../chat/ChatReports';

/** مركز التحكم: كل أقسام الموقع بأعدادها الحقيقية، وما يحق لك فيها، وانتقال مباشر إلى إدارتها. */
export default function Site() {
  const { can, isAdmin } = useSession();
  const { t } = usePrefs();
  const subjects = useCollection<Subject>('subjects');
  const items = useCollection<Item>('items');
  const tasks = useCollection<Task>('tasks', can('tasks') ? {} : { where: ['audience', 'array-contains-any', ['all']] });
  const quizzes = useCollection<Quiz>('quizzes', can('quizzes') ? {} : { where: ['published', '==', true] });
  const posts = useCollection<Announcement>('announcements', { orderBy: ['createdAt', 'desc'], limit: 60 });
  const rooms = useCollection<Room>('rooms');
  const reports = useChatReports();
  const loading = subjects.loading || items.loading || tasks.loading || quizzes.loading || posts.loading || rooms.loading;
  const error = subjects.error ?? items.error ?? tasks.error ?? quizzes.error ?? posts.error ?? rooms.error;
  if (loading || error) return <Status loading={loading} error={error} />;
  const drafts = quizzes.data.filter((q) => !q.published).length;
  const tiles: { to: string; icon: LucideIcon; title: Key; perm: Perm; stats: [Key, number][]; hint: Key }[] = [
    { to: '/subjects', icon: BookOpen, title: 'subjects', perm: 'content', hint: 'siteSubjectsHint', stats: [['subjects', subjects.data.length], ['siteItems', items.data.length]] },
    { to: '/tasks', icon: ListChecks, title: 'tasks', perm: 'tasks', hint: 'siteTasksHint', stats: [['tasks', tasks.data.length]] },
    { to: '/quizzes', icon: ClipboardList, title: 'quizzes', perm: 'quizzes', hint: 'siteQuizzesHint', stats: [['quizzes', quizzes.data.length], ['siteDrafts', drafts]] },
    { to: '/announcements', icon: Megaphone, title: 'announcements', perm: 'announce', hint: 'siteAnnounceHint', stats: [['announcements', posts.data.length]] },
    { to: '/chat', icon: MessagesSquare, title: 'chat', perm: 'chat', hint: 'siteChatHint', stats: [['siteRooms', rooms.data.length], ['cReports', reports.data.length]] },
    { to: '/files', icon: FolderOpen, title: 'files', perm: 'content', hint: 'siteFilesHint', stats: [] },
  ];
  return (
    <section className="group">
      <h2>{t('siteTitle')}</h2>
      <p className="muted">{t(isAdmin ? 'siteAdminNote' : 'siteHelperNote')}</p>
      <ul className="site-grid">
        {tiles.map(({ to, icon: Icon, title, perm, stats, hint }) => {
          const allowed = can(perm);
          return (
            <li key={to} className={allowed ? 'card pad site-tile' : 'card pad site-tile is-off'}>
              <h3><Icon size={20} aria-hidden />{t(title)}</h3>
              <p className="muted">{t(allowed ? hint : 'siteNoPerm')}</p>
              {stats.length > 0 && <p className="site-stats">{stats.map(([k, n]) => <span key={k} className="tag"><bdi>{n}</bdi> {t(k)}</span>)}</p>}
              <Link to={to} className={allowed ? 'btn primary small' : 'btn small'}>{t(allowed ? 'siteManage' : 'siteOpen')}</Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
