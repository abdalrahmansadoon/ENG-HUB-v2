import NibrasIcon from './ui/NibrasIcon';
import { Bell, ChevronDown, Languages, BookOpen, CalendarDays, ChartColumn, ClipboardList, FolderOpen, House, Layers, LayoutGrid, ListChecks, Megaphone, MessagesSquare, Moon, NotebookPen, Search, ShieldCheck, Sun, Timer } from './ui/brandIcons';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useBackend, useSession } from './data/context';
import { useJoinRequests } from './features/admin/useJoinRequests';
import { useAiSettings } from './features/ai/useAiSettings';
import { useChat } from './features/chat/ChatProvider';
import { useInbox } from './features/inbox/inbox';
import { useErrorLog } from './features/errors/useErrorLog';
import { useUsage } from './features/usage/useUsage';
import QuickAdd from './features/QuickAdd';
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

const SearchDialog = lazy(() => import('./features/search/SearchDialog'));
/** أقسام تظهر على الهاتف تحت «المزيد». */
const underMore = /^\/(more|assistant|admin|calendar|study|notes|cards|files|quizzes|stats|announcements|notifications|profile)(\/|$)/;

export default function Layout() {
  const { demo } = useBackend();
  const { user, name, photoURL, isAdmin, can } = useSession();
  const { t, lang, setLang, dark, setTheme } = usePrefs();
  const location = useLocation();
  const tasks = useTasks();
  const { unread } = useInbox();
  const [searching, setSearching] = useState(false);
  const [menu, setMenu] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const updateReady = useUpdateReady();
  const { byTask } = useResponses();
  const requests = useJoinRequests();
  const { unreadChats } = useChat();
  const main = useRef<HTMLElement>(null);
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
  useEffect(() => { window.scrollTo(0, 0); setSearching(false); setMenu(false); }, [location.pathname]);
  // قائمة «المزيد» العلوية تُغلق بالنقر خارجها أو بـ Esc.
  useEffect(() => {
    if (!menu) return;
    const out = (e: Event) => { if (!(e.target as Element).closest('.more-menu')) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    addEventListener('pointerdown', out); addEventListener('keydown', esc);
    return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc); };
  }, [menu]);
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
  const subjects = { to: '/subjects', label: t('subjects'), Icon: BookOpen, badge: 0 };
  const quizzes = { to: '/quizzes', label: t('quizzes'), Icon: ClipboardList, badge: 0 };
  const chatLink = { to: '/chat', label: t('chat'), Icon: MessagesSquare, badge: unreadChats };
  const calendar = { to: '/calendar', label: t('calendar'), Icon: CalendarDays, badge: 0 };
  const study = { to: '/study', label: t('study'), Icon: Timer, badge: 0 };
  // نبراس في الشريط الجانبي (الحاسوب) وتحت «المزيد» (الهاتف)، لمن لم توقفه الإدارة.
  const assistantLink = { to: '/assistant', label: t('aiName'), Icon: NibrasIcon, badge: 0 };
  const tools = [
    { to: '/files', label: t('files'), Icon: FolderOpen, badge: 0 },
    { to: '/notes', label: t('notes'), Icon: NotebookPen, badge: 0 },
    { to: '/cards', label: t('flashcards'), Icon: Layers, badge: 0 },
    { to: '/stats', label: t('stats'), Icon: ChartColumn, badge: 0 },
    { to: '/announcements', label: t('announcements'), Icon: Megaphone, badge: 0 },
  ];
  if (can('members')) tools.push({ to: '/admin', label: t('adminPage'), Icon: ShieldCheck, badge: requests });
  const more = { to: '/more', label: t('more'), Icon: LayoutGrid, badge: requests };
  const links = (list: (typeof home)[]) => list.map(({ to, label, Icon, badge }) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive || (to === '/more' && underMore.test(location.pathname)) ? 'active' : '')}>
      <span className="nav-icon"><Icon size={21} aria-hidden /></span><span>{label}</span>
      {!!badge && <bdi className="badge">{badge}</bdi>}
    </NavLink>
  ));

  return (
    <div className={chat ? (conversation ? 'shell in-chat in-conv' : 'shell in-chat') : assistant ? 'shell in-chat in-conv in-ai' : 'shell'}>
      <button className="btn primary skip" onClick={() => main.current?.focus()}>{t('skip')}</button>
      <div className="frame">
        <header className="appbar">
          <Link to="/" className="brand" dir="ltr" aria-label="Enghub"><Logo size={32} /><span className="wm">Enghub</span></Link>
          <nav className="topnav" aria-label={t('mainNav')}>
            {links([home, taskLink, calendar])}
            <span className="rail-label">{t('railStudy')}</span>
            {links([subjects, quizzes, study, ...tools.filter((x) => ['/notes', '/cards', '/files'].includes(x.to))])}
            <span className="rail-label">{t('railCommunity')}</span>
            {links([chatLink, ...(ai.enabled ? [assistantLink] : []), ...tools.filter((x) => x.to === '/announcements')])}
            <span className="rail-label">{t('railFollow')}</span>
            {links(tools.filter((x) => ['/stats', '/admin'].includes(x.to)))}
            <div className="more-menu">
              <button type="button" className="topnav-more" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu((v) => !v)}>
                <span>{t('more')}</span><ChevronDown size={18} aria-hidden />
              </button>
              {menu && <div className="menu-pop" role="group" aria-label={t('more')}>                <button type="button" className="menu-act" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><span className="nav-icon"><Languages size={21} aria-hidden /></span><span>{lang === 'ar' ? 'English' : 'العربية'}</span></button>
                <button type="button" className="menu-act" onClick={() => setTheme(dark ? 'light' : 'dark')}><span className="nav-icon">{dark ? <Sun size={21} aria-hidden /> : <Moon size={21} aria-hidden />}</span><span>{t(dark ? 'lightMode' : 'darkMode')}</span></button>
              </div>}
            </div>
          </nav>
          <div className="appbar-actions">
            {ai.enabled && <Link to="/assistant" className="icon-btn plain ai-launch mobile-only wide-only" aria-label={t('aiAsk')} title={t('aiAsk')}><NibrasIcon size={22} /></Link>}
            <QuickAdd />
            <button className="icon-btn plain search-btn" aria-label={t('search')} aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearching(true)}>
              <Search size={20} aria-hidden /><span aria-hidden="true">{t('search')}</span><kbd aria-hidden="true" dir="ltr">Ctrl K</kbd>
            </button>
            <Link to="/notifications" className="icon-btn plain bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
              <Bell size={20} aria-hidden />{unread > 0 && <bdi className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</bdi>}
            </Link>
            <button className="icon-btn plain lang-btn mobile-only" lang={lang === 'ar' ? 'en' : 'ar'} aria-label={lang === 'ar' ? 'EN: English' : 'ع: العربية'}
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'EN' : 'ع'}</button>
            <button className="icon-btn plain mobile-only" aria-label={t(dark ? 'lightMode' : 'darkMode')} onClick={() => setTheme(dark ? 'light' : 'dark')}>
              {dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
            </button>
            <Link to="/profile" className="avatar-link" aria-label={t('profile')}><Avatar name={name} url={photoURL} size="small" /><bdi className="avatar-name">{name}</bdi></Link>
          </div>
        </header>
        <main ref={main} tabIndex={-1} className={reading ? 'content' : 'content wide'}>
          <div className="page" key={chat ? 'chat' : location.pathname} data-nav={move.kind}>
            {updateReady && <p className="banner" role="status">{t('updateReady')}<button className="btn small primary" onClick={applyUpdate}>{t('updateNow')}</button></p>}
            {demo && !chat && <p className="banner">{t('demoNote')}</p>}
            {!online && <p className="banner bad" role="status">{t('offline')}</p>}
            <Suspense fallback={<Status loading />}><Outlet /></Suspense>
          </div>
        </main>
      </div>
      <nav className="tabbar" aria-label={t('mainNav')}>{links([home, taskLink, subjects, ...(ai.enabled ? [assistantLink] : []), chatLink, more])}</nav>
      <TimerChip />
      <RoomKeeper />
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </div>
  );
}
