import NibrasIcon from './ui/NibrasIcon';
import { Bell, BookOpen, ClipboardList, House, LayoutGrid, LogOut, Search, ShieldCheck, Timer, UserRound } from './ui/brandIcons';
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
import TimerChip from './features/study/TimerChip';
import RoomKeeper from './features/study/RoomKeeper';
import { useResponses } from './features/tasks/responses';
import { useTasks } from './features/tasks/useTasks';
import { addDays, today } from './lib/dates';
import { applyUpdate, useUpdateReady } from './lib/pwa';
import { Avatar, Status } from './ui/kit';
import Logo from './ui/Logo';
import { usePrefs } from './ui/prefs';

/** ما يمرره الهيكل لصفحاته عبر useOutletContext، كي لا تُفتح اشتراكات الجلسات مرتين. */
export interface ShellContext { planner: Planner }
const SearchDialog = lazy(() => import('./features/search/SearchDialog'));

interface Entry { to: string; label: string; badge?: number; match?: RegExp; sub?: { to: string; label: string }[] }

export default function Layout() {
  const { demo, auth } = useBackend();
  const { user, name, photoURL, isAdmin, can } = useSession();
  const { t } = usePrefs();
  const location = useLocation();
  const tasks = useTasks();
  const { unread } = useInbox();
  const [searching, setSearching] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [menu, setMenu] = useState<string | null>(null);
  const updateReady = useUpdateReady();
  const { byTask } = useResponses();
  const requests = useJoinRequests();
  const { unreadChats } = useChat();
  const main = useRef<HTMLElement>(null);
  const bar = useRef<HTMLElement>(null);
  const planner = usePlanner();
  const ai = useAiSettings();
  useUsage();
  useErrorLog();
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
  // الانتقال (ومنه زر الرجوع) يغلق نافذة البحث والقوائم.
  useEffect(() => { window.scrollTo(0, 0); setSearching(false); setMenu(null); }, [location.pathname]);
  useEffect(() => {
    // Ctrl+K أو ⌘K يفتح البحث من أي صفحة.
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.code !== 'KeyK') return;
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) setSearching(true);
    };
    const away = (e: Event) => { if (!bar.current?.contains(e.target as Node)) setMenu(null); };
    addEventListener('keydown', keys); document.addEventListener('pointerdown', away);
    return () => { removeEventListener('keydown', keys); document.removeEventListener('pointerdown', away); };
  }, []);

  const path = location.pathname;
  const chat = path.startsWith('/chat');
  // محادثة مفتوحة: تملأ شاشة الهاتف دون الشريطين.
  const conversation = /^\/chat\/./.test(path);
  // المساعد يملأ الشاشة كمحادثة: مربع الكتابة ثابت بالأسفل والسجل وحده يتمرر.
  const assistant = path === '/assistant' && !location.search.includes('history');
  // صفحات القراءة (اختبار أو ملاحظة) أضيق من صفحات التصفح.
  const reading = /^\/(quizzes\/[^/]+|notes\/[^/]+|cards(\/[^/]+)?\/review)/.test(path);
  const shellClass = chat ? (conversation ? 'shell in-chat in-conv full' : 'shell in-chat full') : assistant ? 'shell in-chat in-conv in-ai full' : 'shell';

  const nav: Entry[] = [
    { to: '/', label: t('home') },
    { to: '/subjects', label: t('aNavSubjects') },
    { to: '/tasks', label: t('tasks'), badge },
    { to: '/quizzes', label: t('quizzes') },
    { to: '/study', label: t('study'), match: /^\/(study|calendar|cards|notes|stats)(\/|$)/, sub: [
      { to: '/study', label: t('aNavStudy') }, { to: '/calendar', label: t('calendar') }, { to: '/cards', label: t('flashcards') }, { to: '/notes', label: t('notes') }, { to: '/stats', label: t('stats') }] },
    { to: '/files', label: t('g0Library') },
    { to: '/chat', label: t('g0Connect'), badge: unreadChats, match: /^\/(chat|assistant|announcements)(\/|$)/, sub: [
      { to: '/chat', label: t('aNavChat') }, ...(ai.enabled ? [{ to: '/assistant', label: t('aiName') }] : []), { to: '/announcements', label: t('announcements') }] },
  ];
  const isOn = (e: Entry) => (e.match ? e.match.test(path) : e.to === '/' ? path === '/' : path === e.to || path.startsWith(`${e.to}/`));
  // الأجهزة اللمسية لا تُظهر القائمة بالمرور، فنفتحها بأول لمسة ثم ننتقل بالثانية.
  const tap = (e: React.MouseEvent, entry: Entry) => {
    if (!entry.sub || matchMedia('(hover: hover)').matches) return;
    if (menu !== entry.to) { e.preventDefault(); setMenu(entry.to); }
  };
  const tabs = [
    { to: '/', label: t('home'), Icon: House, on: path === '/' },
    { to: '/subjects', label: t('aNavSubjects'), Icon: BookOpen, on: path.startsWith('/subjects') },
    { to: '/tasks', label: t('tasks'), Icon: ClipboardList, on: path.startsWith('/tasks'), badge },
    { to: '/study', label: t('study'), Icon: Timer, on: path.startsWith('/study') },
    { to: '/more', label: t('more'), Icon: LayoutGrid, on: !/^\/(subjects|tasks|study)/.test(path) && path !== '/', badge: requests },
  ];
  const bell = (
    <Link to="/notifications" className="bar-bell" aria-label={unread ? `${t('notifications')}: ${unread} ${t('unreadOne')}` : t('notifications')}>
      <Bell size={20} aria-hidden />{unread > 0 && <i className="dot" aria-hidden="true" />}
    </Link>
  );

  return (
    <div className={shellClass}>
      <button className="btn primary skip" onClick={() => main.current?.focus()}>{t('skip')}</button>
      <header className="appbar" ref={bar}>
        <div className="appbar-in">
          <Link to="/" className="brand" dir="ltr" aria-label="Enghub"><span className="wm">Enghub</span><Logo size={28} /></Link>
          <nav className="topnav" aria-label={t('mainNav')}>
            {nav.map((e) => (
              <div key={e.to} className={`nv${menu === e.to ? ' is-open' : ''}`}>
                <NavLink to={e.to} end={e.to === '/'} className={() => (isOn(e) ? 'nv-link active' : 'nv-link')} aria-haspopup={e.sub ? 'menu' : undefined} aria-expanded={e.sub ? menu === e.to : undefined} onClick={(ev) => tap(ev, e)}>
                  <span>{e.label}</span>{!!e.badge && <bdi className="badge">{e.badge}</bdi>}
                </NavLink>
                {e.sub && <ul className="nv-pop" role="menu">{e.sub.map((s) => <li key={s.to} role="none"><Link role="menuitem" to={s.to} className={path.startsWith(s.to) ? 'active' : ''}>{s.label}</Link></li>)}</ul>}
              </div>
            ))}
          </nav>
          <div className="appbar-end">
            {bell}
            <span className="bar-sep" aria-hidden="true" />
            <div className={`acct${menu === 'acct' ? ' is-open' : ''}`}>
              <button type="button" className="acct-btn" aria-haspopup="menu" aria-expanded={menu === 'acct'} onClick={() => setMenu(menu === 'acct' ? null : 'acct')} aria-label={t('g0Account')}>
                <Avatar name={name} url={photoURL} /><bdi className="acct-name">{name}</bdi>
              </button>
              {menu === 'acct' && (
                <ul className="nv-pop acct-pop" role="menu">
                  <li role="none"><Link role="menuitem" to="/profile"><UserRound size={18} aria-hidden />{t('g0Profile')}</Link></li>
                  <li role="none"><button role="menuitem" type="button" onClick={() => { setMenu(null); setSearching(true); }}><Search size={18} aria-hidden />{t('g0Search')}</button></li>
                  {can('members') && <li role="none"><Link role="menuitem" to="/admin"><ShieldCheck size={18} aria-hidden />{t('adminPage')}{requests > 0 && <bdi className="badge">{requests}</bdi>}</Link></li>}
                  {ai.enabled && <li role="none"><Link role="menuitem" to="/assistant"><NibrasIcon size={18} />{t('aiName')}</Link></li>}
                  <li role="none"><button role="menuitem" type="button" onClick={() => auth.signOut()}><LogOut size={18} className="flip" aria-hidden />{t('signOut')}</button></li>
                </ul>
              )}
            </div>
          </div>
        </div>
      </header>
      <main ref={main} tabIndex={-1} className={reading ? 'content narrow' : 'content'}>
        <div className="page" key={chat ? 'chat' : path}>
          {updateReady && <p className="banner" role="status">{t('updateReady')}<button className="btn small primary" onClick={applyUpdate}>{t('updateNow')}</button></p>}
          {!online && <p className="banner bad" role="status">{t('offline')}</p>}
          <Suspense fallback={<Status loading />}><Outlet context={{ planner } satisfies ShellContext} /></Suspense>
          {demo && !chat && <p className="banner demo-note">{t('demoNote')}</p>}
        </div>
      </main>
      <nav className="tabbar" aria-label={t('mainNav')}>
        {tabs.map(({ to, label, Icon, on, badge: n }) => (
          <NavLink key={to} to={to} end={to === '/'} className={on ? 'active' : ''} aria-label={label} title={label}>
            <Icon size={22} aria-hidden />{!!n && <bdi className="badge">{n}</bdi>}
          </NavLink>
        ))}
      </nav>
      <TimerChip />
      <RoomKeeper />
      {searching && <Suspense fallback={null}><SearchDialog onClose={() => setSearching(false)} /></Suspense>}
    </div>
  );
}
