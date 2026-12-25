import NibrasIcon from '../ui/NibrasIcon';
import { BookOpen, CalendarDays, ChartColumn, ClipboardList, FolderOpen, Layers, ListChecks, Megaphone, MessagesSquare, NIcon, NotebookPen, Search, ShieldCheck, Timer } from '../ui/brandIcons';
import { useState, Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../data/context';
import { Avatar, PageHead } from '../ui/kit';
import { usePrefs } from '../ui/prefs';
import { memberTone } from '../ui/tone';
import { useAiSettings } from './ai/useAiSettings';
import { useJoinRequests } from './admin/useJoinRequests';

const SearchDialog = lazy(() => import('./search/SearchDialog'));

/** كل أقسام التطبيق: ما لا يتسع له الشريط السفلي على الهاتف ولا الشريط العلوي على الكمبيوتر. */
export default function MorePage() {
  const { user, name, photoURL, can } = useSession();
  const { t } = usePrefs();
  const ai = useAiSettings();
  const requests = useJoinRequests();
  const [searching, setSearching] = useState(false);
  const links = [
    ['/subjects', 'aNavSubjects', BookOpen], ['/tasks', 'tasks', ListChecks], ['/quizzes', 'quizzes', ClipboardList],
    ['/files', 'g0Library', FolderOpen], ['/study', 'study', Timer], ['/calendar', 'calendar', CalendarDays],
    ['/cards', 'flashcards', Layers], ['/notes', 'notes', NotebookPen], ['/chat', 'aNavChat', MessagesSquare],
  ] as const;
  return (
    <>
      <PageHead title={t('more')} sub={t('g0MoreSub')} />
      <Link to="/profile" className="m-me" aria-label={t('profile')}>
        <Avatar name={name} url={photoURL} size="large" tone={memberTone(user.uid)} />
        <span className="m-me-text"><strong><bdi>{name}</bdi></strong><span>{t('aPrep')}</span></span>
        <span className="m-me-go">{t('g0Profile')}<NIcon name="arrow-right" size={16} className="flip" aria-hidden /></span>
      </Link>
      <ul className="m-grid">
        {links.map(([to, key, Icon]) => (
          <li key={to}><Link to={to} className="card m-item"><span className="tile"><Icon size={20} aria-hidden /></span><span>{t(key)}</span></Link></li>
        ))}
      </ul>
      <div className="m-chips">
        <button type="button" className="btn" onClick={() => setSearching(true)}><Search size={16} aria-hidden />{t('g0Search')}</button>
        <Link to="/announcements" className="btn"><Megaphone size={16} aria-hidden />{t('announcements')}</Link>
        {ai.enabled && <Link to="/assistant" className="btn"><NibrasIcon size={16} />{t('aiName')}</Link>}
        <Link to="/stats" className="btn"><ChartColumn size={16} aria-hidden />{t('stats')}</Link>
        {can('members') && <Link to="/admin" className="btn"><ShieldCheck size={16} aria-hidden />{t('adminPage')}{requests > 0 && <bdi className="badge">{requests}</bdi>}</Link>}
      </div>
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </>
  );
}
