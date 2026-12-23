import NibrasIcon from './ui/NibrasIcon';
import { Bell, BookOpen, CalendarDays, ChartColumn, ClipboardList, FolderOpen, House, Layers, LayoutGrid, ListChecks, Megaphone, MessagesSquare, NotebookPen, Search, ShieldCheck, Timer } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSession } from './data/context';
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
import BrandLockup from './ui/BrandLockup';
import { usePrefs } from './ui/prefs';

/** ما يمرره الهيكل لصفحاته عبر useOutletContext، كي لا تُفتح اشتراكات الجلسات مرتين. */
export interface ShellContext { planner: Planner; openSearch: () => void }
const SearchDialog = lazy(() => import('./features/search/SearchDialog'));
/** أقسام تظهر على الهاتف تحت «المزيد». */
const underMore = /^\/(more|assistant|admin|calendar|study|notes|cards|files|quizzes|stats|announcements|notifications|profile)(\/|$)/;

/** Labels and page numbers used in the approved interface sheets. */
function sheetFor(path: string): [number, string, string] {
  const sheets: [RegExp, number, string, string][] = [
    [/^\/subjects\/[^/]+\/items\//, 14, 'المحاضرة', 'Lecture'],
    [/^\/subjects\/[^/]+/, 13, 'المقرر', 'Course'],
    [/^\/subjects$/, 10, 'المقررات', 'Courses'],
    [/^\/tasks\//, 9, 'تفاصيل المهمة', 'Task details'],
    [/^\/tasks$/, 7, 'المهام', 'Tasks'],
    [/^\/files/, 15, 'مكتبة الملفات', 'File library'],
    [/^\/search/, 18, 'البحث', 'Search'],
    [/^\/quizzes\/[^/]+\/run/, 22, 'أداء الاختبار', 'Quiz session'],
    [/^\/quizzes\/[^/]+/, 21, 'الاختبار', 'Quiz'],
    [/^\/quizzes$/, 19, 'الاختبارات', 'Quizzes'],
    [/^\/study/, 24, 'المذاكرة', 'Study'],
    [/^\/calendar/, 26, 'التقويم', 'Calendar'],
    [/^\/cards/, 27, 'البطاقات التعليمية', 'Flashcards'],
    [/^\/notes\/[^/]+/, 32, 'الملاحظة', 'Note'],
    [/^\/notes/, 30, 'الملاحظات', 'Notes'],
    [/^\/chat/, 33, 'التواصل', 'Communication'],
    [/^\/assistant/, 35, 'نبراس', 'Nibras'],
    [/^\/announcements/, 37, 'الإعلانات', 'Announcements'],
    [/^\/notifications/, 39, 'الإشعارات', 'Notifications'],
    [/^\/profile/, 41, 'الملف الشخصي', 'Profile'],
    [/^\/stats/, 43, 'الإحصائيات', 'Statistics'],
    [/^\/admin/, 44, 'الإدارة', 'Administration'],
    [/^\/more/, 46, 'المزيد', 'More'],
  ];
  const match = sheets.find(([pattern]) => pattern.test(path));
  return match ? [match[1], match[2], match[3]] : [1, 'الرئيسية', 'Home'];
}

export default function Layout() {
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
  const accountMenu = useRef<HTMLDetailsElement>(null);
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
  useEffect(() => { window.scrollTo(0, 0); setSearching(false); accountMenu.current?.removeAttribute('open'); }, [location.pathname]);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!accountMenu.current?.contains(event.target as Node)) accountMenu.current?.removeAttribute('open');
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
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
  const chatLink = { to: '/chat', label: lang === 'ar' ? 'التواصل' : 'Communication', Icon: MessagesSquare, badge: unreadChats };
  const calendar = { to: '/calendar', label: t('calendar'), Icon: CalendarDays, badge: 0 };
  const study = { to: '/study', label: t('study'), Icon: Timer, badge: 0 };
  // نبراس في الشريط الجانبي (الحاسوب) وتحت «المزيد» (الهاتف)، لمن لم توقفه الإدارة.
  const assistantLink = { to: '/assistant', label: t('aNavAi'), Icon: NibrasIcon, badge: 0 };
  const tools = [
    { to: '/files', label: lang === 'ar' ? 'المكتبة' : 'Library', Icon: FolderOpen, badge: 0 },
    { to: '/notes', label: t('notes'), Icon: NotebookPen, badge: 0 },
    { to: '/cards', label: t('flashcards'), Icon: Layers, badge: 0 },
    { to: '/stats', label: t('stats'), Icon: ChartColumn, badge: 0 },
    { to: '/announcements', label: t('announcements'), Icon: Megaphone, badge: 0 },
  ];
  if (can('members')) tools.push({ to: '/admin', label: t('adminPage'), Icon: ShieldCheck, badge: requests });
  const more = { to: '/more', label: t('more'), Icon: LayoutGrid, badge: requests };
  const sheet = sheetFor(location.pathname);
  const links = (list: { to: string; label: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>; badge: number }[]) => list.map(({ to, label, Icon, badge }) => (
    <NavLink key={to} to={to} end={to === '/'} title={label} className={({ isActive }) => (isActive || (to === '/more' && underMore.test(location.pathname)) ? 'nav on' : 'nav')}>
      <span className="nav-glyph"><Icon size={22} aria-hidden /></span><span className="nav-text">{label}</span>
      {!!badge && <bdi className="badge">{badge}</bdi>}
    </NavLink>
  ));

  return (
    <div className={chat ? (conversation ? 'shell in-chat in-conv' : 'shell in-chat') : assistant ? 'shell in-chat in-conv in-ai' : 'shell'}>
      <button className="btn primary skip" onClick={() => main.current?.focus()}>{t('skip')}</button>
      <div className="app-frame">
        <header className="top">
          <Link to="/" className="brand" dir="ltr" aria-label="Enghub"><BrandLockup /></Link>
          <nav className="primary-nav" aria-label={t('mainNav')}>
            {links([home, subjects, taskLink, quizzes, study, tools.find((x) => x.to === '/files')!, chatLink])}
          </nav>
          <Link to="/profile" className="user-block user-mobile" aria-label={t('profile')} title={name}>
            <Avatar name={name} url={photoURL} />
          </Link>
          <div className="utilities">
            <Link to="/notifications" className="ut bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
              <Bell size={20} aria-hidden />{unread > 0 && <bdi className="badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</bdi>}
            </Link>
          </div>
          <details className="account-menu" ref={accountMenu}>
            <summary className="user-block" title={name} aria-label={t('profile')}>
              <Avatar name={name} url={photoURL} /><bdi className="user-name">{name}</bdi>
            </summary>
            <div className="nav-more-menu">
              <Link to="/profile" className="account-profile">{t('profile')}</Link>
              {links([calendar, ...(ai.enabled ? [assistantLink] : []), ...tools.filter((x) => x.to !== '/files')])}
              <button type="button" onClick={() => { accountMenu.current?.removeAttribute('open'); setSearching(true); }}><Search size={20} aria-hidden />{t('search')}</button>
            </div>
          </details>
        </header>
        <main ref={main} tabIndex={-1} className={reading ? 'screen-content reading-content' : 'screen-content'}>
          <div className="screen-body" key={chat ? 'chat' : location.pathname} data-nav={move.kind}>
            {updateReady && <p className="banner" role="status">{t('updateReady')}<button className="btn small primary" onClick={applyUpdate}>{t('updateNow')}</button></p>}
            {!online && <p className="banner bad" role="status">{t('offline')}</p>}
            <Suspense fallback={<Status loading />}><Outlet context={{ planner, openSearch: () => setSearching(true) } satisfies ShellContext} /></Suspense>
          </div>
        </main>
        <footer className="sheet-footer" aria-hidden="true">
          <span>Enghub · {lang === 'ar' ? sheet[1] : sheet[2]}</span>
          <span className="sheet-number" dir="ltr">STUDENT WORKSPACE &nbsp; / &nbsp; {String(sheet[0]).padStart(2, '0')} / 46</span>
        </footer>
      </div>
      <nav className="mobile-bottom" aria-label={t('mainNav')}>{links([home, subjects, taskLink, study, more])}</nav>
      <TimerChip />
      <RoomKeeper />
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </div>
  );
}
