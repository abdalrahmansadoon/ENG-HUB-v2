import NibrasIcon from './ui/NibrasIcon';
import { Bell, BookOpen, CalendarDays, ChartColumn, ChevronDown, ClipboardList, FolderOpen, House, Layers, LayoutGrid, ListChecks, Megaphone, MessagesSquare, NotebookPen, Search, ShieldCheck, Timer } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useBackend, useSession } from './data/context';
import { useJoinRequests } from './features/admin/useJoinRequests';
import { useAiSettings } from './features/ai/useAiSettings';
import { useChat } from './features/chat/ChatProvider';
import { useInbox } from './features/inbox/inbox';
import { useErrorLog } from './features/errors/useErrorLog';
import { useUsage } from './features/usage/useUsage';
import { usePlanner, type Planner } from './features/planner/usePlanner';
import TimerChip from './features/study/TimerChip';
import RoomKeeper from './features/study/RoomKeeper';
import { useResponses } from './features/tasks/responses';
import { useTasks } from './features/tasks/useTasks';
import { addDays, today } from './lib/dates';
import { navKind, type NavKind } from './lib/nav';
import { applyUpdate, useUpdateReady } from './lib/pwa';
import { Avatar, Status } from './ui/kit';
import Logo from './ui/Logo';
import { usePrefs } from './ui/prefs';

/** ما يمرره الهيكل لصفحاته عبر useOutletContext، كي لا تُفتح اشتراكات الجلسات مرتين. */
export interface ShellContext { planner: Planner; openSearch: () => void }
const SearchDialog = lazy(() => import('./features/search/SearchDialog'));
/** أقسام تظهر على الهاتف تحت «المزيد». */
const underMore = /^\/(more|assistant|admin|calendar|study|notes|cards|files|quizzes|stats|announcements|notifications|profile)(\/|$)/;

export default function Layout() {
  const { demo } = useBackend();
  const { user, name, photoURL, isAdmin, can } = useSession();
  const { t } = usePrefs();
  const location = useLocation();
  const tasks = useTasks();
  const { unread } = useInbox();
  const [searching, setSearching] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const updateReady = useUpdateReady();
  const { byTask } = useResponses();
  const requests = useJoinRequests();
  const { unreadChats } = useChat();
  const main = useRef<HTMLElement>(null);
  const planner = usePlanner();
  const ai = useAiSettings();
  useUsage();
  useErrorLog();
  // اتجاه آخر انتقال، يُحسب أثناء الرسم ليظهر من أول إطار، ويزول بعد انتهاء الحركة.
  const [move, setMove] = useState<{ path: string; kind?: NavKind }>({ path: location.pathname });
  if (move.path !== location.pathname) setMove({ path: location.pathname, kind: navKind(move.path, location.pathname) });
  useEffect(() => {
    if (!move.kind) return;
    const timer = setTimeout(() => setMove((m) => ({ path: m.path })), 450);
    return () => clearTimeout(timer);
  }, [move]);
  // شارة المهام: مهام الدفعة القريبة التي لم يرد عليها العضو.
  const soon = addDays(today(), 7);
  const badge = isAdmin ? 0 : tasks.data.filter((x) => !x.personal && !x.cancelled && x.dueDate >= today() && x.dueDate <= soon
    && (x.audience.includes('all') || x.audience.includes(user.uid))
    && byTask[x.id] && !byTask[x.id].some((r) => r.id === user.uid)).length;
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener('online', update); addEventListener('offline', update);
    return () => { removeEventListener('online', update); removeEventListener('offline', update); };
  }, []);
  // الانتقال (ومنه زر الرجوع) يغلق نافذة البحث.
  useEffect(() => { window.scrollTo(0, 0); setSearching(false); }, [location.pathname]);
  useEffect(() => {
    // Ctrl+K أو ⌘K يفتح البحث من أي صفحة.
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.code !== 'KeyK') return;
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) setSearching(true);
    };
    addEventListener('keydown', keys);
    return () => removeEventListener('keydown', keys);
  }, []);

  const chat = location.pathname.startsWith('/chat');
  // محادثة مفتوحة: تملأ شاشة الهاتف دون الشريطين.
  const conversation = /^\/chat\/./.test(location.pathname);
  // المساعد يملأ الشاشة كمحادثة: مربع الكتابة ثابت بالأسفل والسجل وحده يتمرر.
  const assistant = location.pathname === '/assistant';
  // صفحات القراءة (اختبار أو ملاحظة) أضيق من صفحات التصفح.
  const reading = /^\/(quizzes\/[^/]+|notes\/[^/]+|cards(\/[^/]+)?\/review)/.test(location.pathname);
  const home = { to: '/', label: t('home'), Icon: House, badge: 0 };
  const taskLink = { to: '/tasks', label: t('tasks'), Icon: ListChecks, badge };
  const subjects = { to: '/subjects', label: t('aNavSubjects'), Icon: BookOpen, badge: 0 };
  const quizzes = { to: '/quizzes', label: t('quizzes'), Icon: ClipboardList, badge: 0 };
  const chatLink = { to: '/chat', label: t('aNavChat'), Icon: MessagesSquare, badge: unreadChats };
  const calendar = { to: '/calendar', label: t('calendar'), Icon: CalendarDays, badge: 0 };
  const study = { to: '/study', label: t('aNavStudy'), Icon: Timer, badge: 0 };
  // نبراس في الشريط الجانبي (الحاسوب) وتحت «المزيد» (الهاتف)، لمن لم توقفه الإدارة.
  const assistantLink = { to: '/assistant', label: t('aNavAi'), Icon: NibrasIcon, badge: 0 };
  const tools = [
    { to: '/files', label: t('aNavFiles'), Icon: FolderOpen, badge: 0 },
    { to: '/notes', label: t('notes'), Icon: NotebookPen, badge: 0 },
    { to: '/cards', label: t('flashcards'), Icon: Layers, badge: 0 },
    { to: '/stats', label: t('stats'), Icon: ChartColumn, badge: 0 },
    { to: '/announcements', label: t('announcements'), Icon: Megaphone, badge: 0 },
  ];
  if (can('members')) tools.push({ to: '/admin', label: t('adminPage'), Icon: ShieldCheck, badge: requests });
  const more = { to: '/more', label: t('more'), Icon: LayoutGrid, badge: requests };
  const links = (list: { to: string; label: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; badge: number }[]) => list.map(({ to, label, Icon, badge }) => (
    <NavLink key={to} to={to} end={to === '/'} title={label} className={({ isActive }) => (isActive || (to === '/more' && underMore.test(location.pathname)) ? 'active' : '')}>
      <span className="nav-icon"><Icon size={22} aria-hidden /></span><span className="nav-label">{label}</span>
      {!!badge && <bdi className="badge">{badge}</bdi>}
    </NavLink>
  ));

  return (
    <div className={chat ? (conversation ? 'shell in-chat in-conv' : 'shell in-chat') : assistant ? 'shell in-chat in-conv in-ai' : 'shell'}>
      <button className="btn primary skip" onClick={() => main.current?.focus()}>{t('skip')}</button>
      <div className="frame">
        <header className="appbar">
          <Link to="/" className="brand" dir="ltr" aria-label="Enghub"><Logo size={34} /><span className="wm">Enghub</span></Link>
          <nav className="topnav" aria-label={t('mainNav')}>
            {links([home, subjects, taskLink, quizzes, study, tools.find((x) => x.to === '/files')!, chatLink])}
            <details className="nav-more">
              <summary className={underMore.test(location.pathname) && !location.pathname.startsWith('/study') && !location.pathname.startsWith('/files') && !location.pathname.startsWith('/quizzes') ? 'active' : ''}>{t('more')} <ChevronDown size={15} aria-hidden /></summary>
              <div className="nav-more-menu">
                {links([calendar, ...(ai.enabled ? [assistantLink] : []), ...tools.filter((x) => x.to !== '/files')])}
                <button type="button" onClick={(e) => { e.currentTarget.closest('details')?.removeAttribute('open'); setSearching(true); }}><Search size={20} aria-hidden />{t('search')}</button>
              </div>
            </details>
          </nav>
          <Link to="/profile" className="usercard" aria-label={t('profile')} title={name}>
            <Avatar name={name} url={photoURL} />
            <span className="usercard-text"><bdi className="usercard-name">{name}</bdi><span>{t('profile')}</span></span>
          </Link>
          <div className="appbar-actions mobile-only">
            <Link to="/notifications" className="icon-btn plain bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
              <Bell size={20} aria-hidden />{unread > 0 && <bdi className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</bdi>}
            </Link>
          </div>
        </header>
        <main ref={main} tabIndex={-1} className={reading ? 'content' : 'content wide'}>
          <div className="page" key={chat ? 'chat' : location.pathname} data-nav={move.kind}>
            {updateReady && <p className="banner" role="status">{t('updateReady')}<button className="btn small primary" onClick={applyUpdate}>{t('updateNow')}</button></p>}
            {demo && !chat && <p className="banner">{t('demoNote')}</p>}
            {!online && <p className="banner bad" role="status">{t('offline')}</p>}
            <Suspense fallback={<Status loading />}><Outlet context={{ planner, openSearch: () => setSearching(true) } satisfies ShellContext} /></Suspense>
          </div>
        </main>
      </div>
      <nav className="tabbar" aria-label={t('mainNav')}>{links([home, subjects, taskLink, study, more])}</nav>
      <TimerChip />
      <RoomKeeper />
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </div>
  );
}
