import NibrasIcon from '../ui/NibrasIcon';
import { Bell, CalendarDays, ChartColumn, ChevronLeft, ChevronRight, ClipboardList, FolderOpen, Languages, Layers, Megaphone, MessagesSquare, Moon, NotebookPen, Settings2, ShieldCheck, Sun, Timer } from '../ui/brandIcons';
import { Link, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../Layout';
import { useSession } from '../data/context';
import { Avatar, PageHead } from '../ui/kit';
import { usePrefs } from '../ui/prefs';
import { memberTone } from '../ui/tone';
import { useJoinRequests } from './admin/useJoinRequests';
import { useInbox } from './inbox/inbox';
import { useAiSettings } from './ai/useAiSettings';
import { savedTerm, terms } from './subjects/terms';

/** كل أقسام التطبيق على الهاتف، حيث لا يتسع شريط التنقل لها. */
export default function MorePage() {
  const { user, name, photoURL, can } = useSession();
  const { openSearch } = useOutletContext<ShellContext>();
  const requests = useJoinRequests();
  const { t, lang, setLang, dark, setTheme } = usePrefs();
  const { unread } = useInbox();
  const ai = useAiSettings();
  const [, termNo] = savedTerm();
  const termKey = terms.find(([v]) => v === termNo)?.[1] ?? 'term1';
  const Chevron = lang === 'ar' ? ChevronLeft : ChevronRight;
  // أيقونات داكنة لبعض الصفوف كما في التصميم
  const ink = new Set(['flashcards', 'notes', 'files', 'stats']);
  const links = [
    ['/calendar', 'calendar', CalendarDays], ['/study', 'study', Timer], ['/quizzes', 'quizzes', ClipboardList], ['/chat', 'chat', MessagesSquare], ['/cards', 'flashcards', Layers], ['/notes', 'notes', NotebookPen], ['/files', 'files', FolderOpen],
    ...(ai.enabled ? [['/assistant', 'aiName', NibrasIcon] as const] : []),
    ['/announcements', 'announcements', Megaphone], ['/notifications', 'notifications', Bell], ['/stats', 'stats', ChartColumn],
    ...(can('members') ? [['/admin', 'adminPage', ShieldCheck] as const] : []),
    ['/profile', 'fSettings', Settings2],
  ] as const;
  return (
    <>
      <PageHead title={t('more')} />
      <Link to="/profile" className="mr-me" aria-label={t('profile')}>
        <Avatar name={name} url={photoURL} size="large" tone={memberTone(user.uid)} />
        <span className="mr-account-text"><strong><bdi>{name}</bdi></strong><span>{t('aPrep')} · {t(termKey)}</span></span>
        <Chevron size={20} aria-hidden />
      </Link>
      <ul className="mr-list">
        {links.map(([to, key, Icon]) => (
          <li key={to}>
            <Link to={to}>
              <span className={ink.has(key) ? 'f-ico is-ink' : 'f-ico'}><Icon size={22} aria-hidden /></span>
              <span className="mr-label">{t(key)}</span>
              {key === 'notifications' && unread > 0 && <bdi className="mr-badge">{unread}</bdi>}
              {key === 'adminPage' && requests > 0 && <bdi className="mr-badge">{requests}</bdi>}
              <Chevron size={20} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mr-quick">
        <button type="button" className="btn" onClick={openSearch}>{t('search')}</button>
        <button type="button" className="btn" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages size={18} aria-hidden />{lang === 'ar' ? 'English' : 'العربية'}</button>
        <button type="button" className="btn" onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}{t(dark ? 'lightMode' : 'darkMode')}</button>
      </div>
    </>
  );
}
