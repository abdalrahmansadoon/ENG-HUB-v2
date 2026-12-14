import NibrasIcon from './ui/NibrasIcon';
import { Bell, BookOpen, CalendarDays, ChartColumn, ClipboardList, FolderOpen, House, Layers, LayoutGrid, ListChecks, Megaphone, MessagesSquare, NIcon, NotebookPen, Search, ShieldCheck, Timer } from './ui/brandIcons';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useBackend, useSession } from './data/context';
import { useJoinRequests } from './features/admin/useJoinRequests';
import { useAiSettings } from './features/ai/useAiSettings';
import { useChat } from './features/chat/ChatProvider';
import { useInbox } from './features/inbox/inbox';
import { useErrorLog } from './features/errors/useErrorLog';
import { useUsage } from './features/usage/useUsage';
import { usePlanner, type Planner } from './features/planner/usePlanner';
import { savedTerm, terms } from './features/subjects/terms';
import QuickAdd from './features/QuickAdd';
import TimerChip from './features/study/TimerChip';
import RoomKeeper from './features/study/RoomKeeper';
import { useResponses } from './features/tasks/responses';
import { useTasks } from './features/tasks/useTasks';
import { addDays, today } from './lib/dates';
import { streakKey } from './lib/home';
import { navKind, type NavKind } from './lib/nav';
import { applyUpdate, useUpdateReady } from './lib/pwa';
import { Avatar, Status } from './ui/kit';
import Logo from './ui/Logo';
import { usePrefs } from './ui/prefs';

/** ما يمرره الهيكل لصفحاته عبر useOutletContext، كي لا تُفتح اشتراكات الجلسات مرتين. */
export interface ShellContext { planner: Planner }
const SearchDialog = lazy(() => import('./features/search/SearchDialog'));
/** أقسام تظهر على الهاتف تحت «المزيد». */
const underMore = /^\/(more|assistant|admin|calendar|study|notes|cards|files|quizzes|stats|announcements|notifications|profile)(\/|$)/;

export default function Layout() {
  const { demo } = useBackend();
  const { user, name, photoURL, isAdmin, can } = useSession();
  const { t, lang } = usePrefs();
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
  // طي العمود الجانبي يُحفظ بين الزيارات.
  const [mini, setMini] = useState(() => { try { return localStorage.getItem('enghub.rail') === 'collapsed'; } catch { return false; } });
  const toggleRail = () => setMini((v) => { try { localStorage.setItem('enghub.rail', v ? 'open' : 'collapsed'); } catch { /* التخزين غير متاح */ } return !v; });
  const [, termNo] = savedTerm();
  const termKey = terms.find(([v]) => v === termNo)?.[1] ?? 'term1';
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
  const links = (list: (typeof home)[]) => list.map(({ to, label, Icon, badge }) => (
    <NavLink key={to} to={to} end={to === '/'} title={label} className={({ isActive }) => (isActive || (to === '/more' && underMore.test(location.pathname)) ? 'active' : '')}>
      <span className="nav-icon"><Icon size={22} aria-hidden /></span><span className="nav-label">{label}</span>
      {!!badge && <bdi className="badge">{badge}</bdi>}
    </NavLink>
  ));
  const streak = planner.loading || planner.error ? 0 : planner.streak;
  const Chevron = (lang === 'ar') === mini ? 'chevron-left' : 'chevron-right';

  return (
    <div className={`${chat ? (conversation ? 'shell in-chat in-conv' : 'shell in-chat') : assistant ? 'shell in-chat in-conv in-ai' : 'shell'}${mini ? ' rail-min' : ''}`}>
      <button className="btn primary skip" onClick={() => main.current?.focus()}>{t('skip')}</button>
      <div className="frame">
        <header className="appbar">
          <div className="rail-top">
            <Link to="/" className="brand" dir="ltr" aria-label="Enghub"><Logo size={34} /><span className="wm">Enghub</span></Link>
            <button type="button" className="rail-toggle" aria-label={t(mini ? 'aRailOpen' : 'aRailClose')} aria-expanded={!mini} onClick={toggleRail}><NIcon name={Chevron} size={16} aria-hidden /></button>
          </div>
          <nav className="topnav" aria-label={t('mainNav')}>
            {links([home, taskLink, calendar])}
            <span className="rail-label">{t('railStudy')}</span>
            {links([subjects, quizzes, study, ...['/notes', '/cards', '/files'].map((to) => tools.find((x) => x.to === to)!)])}
            <span className="rail-label">{t('railCommunity')}</span>
            {links([chatLink, ...(ai.enabled ? [assistantLink] : []), ...tools.filter((x) => x.to === '/announcements')])}
            <span className="rail-label">{t('railFollow')}</span>
            {links(tools.filter((x) => ['/stats', '/admin'].includes(x.to)))}
          </nav>
          <Link to="/profile" className="usercard" aria-label={t('profile')} title={name}>
            <Avatar name={name} url={photoURL} />
            <span className="usercard-text"><bdi className="usercard-name">{name}</bdi><span>{t('aPrep')} · {t(termKey)}</span></span>
          </Link>
          <div className="appbar-actions mobile-only">
            {ai.enabled && <Link to="/assistant" className="icon-btn plain ai-launch wide-only" aria-label={t('aiAsk')} title={t('aiAsk')}><NibrasIcon size={22} /></Link>}
            <QuickAdd />
            <button className="icon-btn plain search-btn" aria-label={t('search')} aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearching(true)}>
              <Search size={20} aria-hidden /><span aria-hidden="true">{t('search')}</span><kbd aria-hidden="true" dir="ltr">Ctrl K</kbd>
            </button>
            <Link to="/notifications" className="icon-btn plain bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
              <Bell size={20} aria-hidden />{unread > 0 && <bdi className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</bdi>}
            </Link>
          </div>
        </header>
        <main ref={main} tabIndex={-1} className={reading ? 'content' : 'content wide'}>
          {/* أدوات كل صفحة: تتحرك مع المحتوى ولا شريط علوي ثابتاً لها. */}
          <div className="shell-tools" role="toolbar" aria-label={t('aTools')}>
            {streak > 0 && <Link to="/study" className="tb-streak"><NIcon name="bolt" size={20} aria-hidden /><span>{t(streakKey(streak)).replace('{n}', String(streak))}</span></Link>}
            <button type="button" className="tb-search" aria-label={t('search')} aria-keyshortcuts="Control+K Meta+K" onClick={() => setSearching(true)}>
              <Search size={20} aria-hidden /><span>{t('aSearchHint')}</span><kbd aria-hidden="true" dir="ltr">Ctrl K</kbd>
            </button>
            <Link to="/notifications" className="tb-bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
              <NIcon name="bell" size={20} aria-hidden />{unread > 0 && <i aria-hidden="true" />}
            </Link>
            <QuickAdd className="tb-add" />
          </div>
          <div className="page" key={chat ? 'chat' : location.pathname} data-nav={move.kind}>
            {updateReady && <p className="banner" role="status">{t('updateReady')}<button className="btn small primary" onClick={applyUpdate}>{t('updateNow')}</button></p>}
            {demo && !chat && <p className="banner">{t('demoNote')}</p>}
            {!online && <p className="banner bad" role="status">{t('offline')}</p>}
            <Suspense fallback={<Status loading />}><Outlet context={{ planner } satisfies ShellContext} /></Suspense>
          </div>
        </main>
      </div>
      <nav className="tabbar" aria-label={t('mainNav')}>{links([home, taskLink, subjects, ...(ai.enabled ? [{ ...assistantLink, label: t('aiName') }] : []), chatLink, more])}</nav>
      <TimerChip />
      <RoomKeeper />
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </div>
  );
}
