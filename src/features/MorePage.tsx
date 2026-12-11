import NibrasIcon from '../ui/NibrasIcon';
import { Bell, CalendarDays, ChartColumn, ClipboardList, FolderOpen, Languages, Layers, Megaphone, Moon, NotebookPen, ShieldCheck, Sun, Timer, UserRound } from '../ui/brandIcons';
import { Link } from 'react-router-dom';
import { useSession } from '../data/context';
import { Avatar, PageHead } from '../ui/kit';
import { usePrefs } from '../ui/prefs';
import { useJoinRequests } from './admin/useJoinRequests';
import { useInbox } from './inbox/inbox';
import { useAiSettings } from './ai/useAiSettings';

/** كل أقسام التطبيق على الهاتف، حيث لا يتسع شريط التنقل لها. */
export default function MorePage() {
  const { name, photoURL, isAdmin, staff, can } = useSession();
  const requests = useJoinRequests();
  const { t, lang, setLang, dark, setTheme } = usePrefs();
  const { unread } = useInbox();
  const ai = useAiSettings();
  const links = [
    ['/calendar', 'calendar', CalendarDays], ['/study', 'study', Timer], ['/notes', 'notes', NotebookPen], ['/cards', 'flashcards', Layers],
    ...(ai.enabled ? [['/assistant', 'aiName', NibrasIcon] as const] : []),
    ['/quizzes', 'quizzes', ClipboardList], ['/files', 'files', FolderOpen], ['/stats', 'stats', ChartColumn], ['/announcements', 'announcements', Megaphone], ['/notifications', 'notifications', Bell],
  ] as const;
  return (
    <>
      <PageHead title={t('more')} />
      <Link to="/profile" className="card row link">
        <Avatar name={name} url={photoURL} />
        <span className="row-main"><strong><bdi>{name}</bdi></strong><span className="meta">{t(isAdmin ? 'admin' : staff ? 'helper' : 'member')}</span></span>
        <span className="tag"><UserRound size={14} aria-hidden /> {t('profile')}</span>
      </Link>
      <ul className="quick sections">
        {can('members') && <li><Link to="/admin"><span className="tile small"><ShieldCheck size={18} aria-hidden /></span>{t('adminPage')}{requests > 0 && <bdi className="tag day-tag">{requests}</bdi>}</Link></li>}
        {links.map(([to, key, Icon]) => (
          <li key={to}><Link to={to}><span className="tile small"><Icon size={18} aria-hidden /></span>{t(key)}{key === 'notifications' && unread > 0 && <bdi className="tag declined">{unread}</bdi>}</Link></li>
        ))}
      </ul>
      <div className="actions">
        <button type="button" className="btn" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages size={18} aria-hidden />{lang === 'ar' ? 'English' : 'العربية'}</button>
        <button type="button" className="btn" onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}{t(dark ? 'lightMode' : 'darkMode')}</button>
      </div>
    </>
  );
}
