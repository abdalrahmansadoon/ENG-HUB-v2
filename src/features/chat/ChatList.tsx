import { Archive, ArchiveRestore, ArrowLeft, ArrowRight, Bell, BellOff, CheckCheck as ReadAll, UserRound, PinOff, Check, CheckCheck, Clock, Flag, Lock, MessageSquarePlus, PanelLeftClose, PanelRightClose, Pin, Search } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../../data/context';
import { convRoute, readState } from '../../lib/chat';
import { normalize } from '../../lib/search';
import { Dialog, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { PersonButton, useOpenPerson } from '../people/Person';
import { useChat, type Conv } from './ChatProvider';
import ChatReports, { useChatReports } from './ChatReports';
import ConvAvatar from './ConvAvatar';
import { listTime, summary } from './format';
import NewChat from './NewChat';

const filters = ['cAll', 'cUnread', 'cDirect', 'cGroups'] as const;
type Filter = (typeof filters)[number];
const fits = (c: Conv, f: Filter) => f === 'cAll' || (f === 'cUnread' ? c.unread > 0 : f === 'cDirect' ? c.type === 'dm' : c.type !== 'dm');
/** أقسام القائمة: غرف المقررات ثم العامة ثم الخاصة والمجموعات، وداخل كل قسم الترتيب نفسه. */
const sectionsOf = (rows: Conv[]) => ([
  { id: 'subject', label: 'eSecSubjects', rows: rows.filter((c) => c.type === 'subject') },
  { id: 'general', label: 'eSecGeneral', rows: rows.filter((c) => c.type === 'general') },
  { id: 'private', label: 'eSecPrivate', rows: rows.filter((c) => c.type !== 'subject' && c.type !== 'general') },
] as const).filter((x) => x.rows.length);
const draftOf = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

export default function ChatList({ active, open, onFold }: { active?: string; open: boolean; onFold?(): void }) {
  const { t, lang } = usePrefs();
  const { can, rules7, rules7Old } = useSession();
  const { list, loading, error } = useChat();
  const reports = useChatReports();
  const [filter, setFilter] = useState<Filter>('cAll');
  const [archive, setArchive] = useState(false);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<'new' | 'reports' | null>(null);
  const wanted = normalize(search.trim());
  const archived = list.filter((c) => c.archived);
  // البحث يشمل المؤرشفة.
  const shown = (wanted ? list : list.filter((c) => c.archived === archive && fits(c, filter)))
    .filter((c) => !wanted || normalize(`${c.title} ${c.last?.text ?? ''}`).includes(wanted));
  const Title = open ? 'h2' : 'h1';
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  const Fold = lang === 'ar' ? PanelRightClose : PanelLeftClose;

  return (
    <aside className="c-list" aria-label={t('cBackToChats')}>
      <header className="c-list-head">
        {archive && <button type="button" className="icon-btn plain" aria-label={t('cBackToChats')} onClick={() => setArchive(false)}><Back size={20} aria-hidden /></button>}
        <Title>{t(archive ? 'cArchived' : 'chat')}</Title>
        {can('chat') && rules7 && <button type="button" className="icon-btn plain c-flag" aria-label={reports.data.length ? `${t('cReports')}: ${reports.data.length}` : t('cReports')} onClick={() => setDialog('reports')}>
          <Flag size={20} aria-hidden />{reports.data.length > 0 && <bdi className="c-count-badge" aria-hidden="true">{reports.data.length}</bdi>}</button>}
        {onFold && <button type="button" data-fold className="icon-btn plain c-wide" aria-label={t('cHideList')} title={t('cHideList')} onClick={onFold}><Fold size={20} aria-hidden /></button>}
      </header>
      <div className="c-find">
        <Search size={18} aria-hidden />
        <input type="search" aria-label={t('cSearchChats')} placeholder={t('cSearchChats')} value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {!archive && !wanted && <div className="c-filters" role="group" aria-label={t('cFilters')}>
        {filters.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(f)}</button>)}
      </div>}
      <div className="c-scroll">
        {rules7Old && can('chat') && <p className="banner">{t('rules7Chat')}</p>}
        <Status loading={loading && !list.length} error={error} />
        {!archive && !wanted && filter === 'cAll' && archived.length > 0 && <button type="button" className="c-archived" onClick={() => setArchive(true)}>
          <Archive size={20} aria-hidden /><span>{t('cArchived')}</span><bdi>{archived.length}</bdi></button>}
        {sectionsOf(shown).map(({ id, label, rows }) => (
          <section key={id} className="c-sec" aria-label={t(label)}>
            <h3 className="c-sec-title">{t(label)}</h3>
            <ul>{rows.map((c) => <Row key={c.key} conv={c} active={c.key === active} />)}</ul>
          </section>
        ))}
        {!loading && !shown.length && <p className="c-none">{t(wanted ? 'cNoneFound' : filter === 'cUnread' ? 'cNoneUnread' : filter === 'cDirect' ? 'cNoneDirect' : 'cNoneFound')}</p>}
      </div>
      {rules7 && <button type="button" className="c-new" aria-label={t('cNew')} title={t('cNew')} aria-haspopup="dialog" onClick={() => setDialog('new')}><MessageSquarePlus size={24} aria-hidden /><span className="c-new-txt">{t('cNew')}</span></button>}
      {dialog === 'new' && <NewChat onClose={() => setDialog(null)} />}
      {dialog === 'reports' && <Dialog title={t('cReports')} onClose={() => setDialog(null)}><ChatReports reports={reports} onNavigate={() => setDialog(null)} /></Dialog>}
    </aside>
  );
}

function Row({ conv: c, active }: { conv: Conv; active: boolean }) {
  const { t, lang } = usePrefs();
  const { user } = useSession();
  const me = user.uid;
  const m = c.last;
  const own = m?.uid === me;
  const draft = active ? null : draftOf(`enghub.draft:${me}:${c.key}`);
  const { setFlag, markRead } = useChat();
  const openPerson = useOpenPerson();
  const [menu, setMenu] = useState(false);
  const state = own && c.chat ? readState(c.chat, me, m!.createdAt) : 'none';
  const read = state === 'all';
  return (
    <li className="c-row" onContextMenu={(e) => { e.preventDefault(); setMenu(true); }}>
      {/* صورة الشخص تفتح حسابه، وبقية السطر تفتح المحادثة. */}
      {c.type === 'dm' && c.partner && <PersonButton uid={c.partner} name={c.title} className="c-row-person"><ConvAvatar conv={c} /></PersonButton>}
      <Link to={convRoute(c.kind, c.id)} className={['c-item', c.type === 'dm' && 'has-person', c.unread > 0 && 'unread'].filter(Boolean).join(' ')} aria-current={active ? 'page' : undefined}>
        {c.type !== 'dm' && (c.kind === 'room' ? <span className="c-hash" aria-hidden>#</span> : <ConvAvatar conv={c} />)}
        <span className="c-item-main">
          <span className="c-item-top">
            <strong><bdi>{c.title}</bdi></strong>
            {c.room?.locked && <Lock size={13} aria-label={t('cLockedRoom')} />}
            {m && <time dateTime={new Date(m.createdAt).toISOString()}>{listTime(m.createdAt, lang, t)}</time>}
          </span>
          <span className="c-item-bottom">
            <span className="c-preview">
              {draft ? <><em>{t('cDraft')}: </em><bdi>{draft}</bdi></> : m ? <>
                {own && <span className={read ? 'c-tick read' : 'c-tick'} role="img" aria-label={t(m.pending ? 'cSending' : read ? 'cRead' : state === 'some' ? 'cReadSome' : 'cSent')}>{m.pending ? <Clock size={13} /> : state !== 'none' ? <CheckCheck size={16} /> : <Check size={15} />}</span>}
                {!own && c.type !== 'dm' && <><bdi>{m.name}</bdi>: </>}<bdi>{summary(m, t)}</bdi>
              </> : t('cNoLast')}
            </span>
            {c.muted && <BellOff size={15} aria-label={t('cMutedChat')} />}
            {c.pinned && <Pin size={15} aria-label={t('cPinnedChat')} />}
            {c.unread > 0 && <span className={c.muted ? 'c-unread-count quiet' : 'c-unread-count'}><bdi>{c.unread > 99 ? '99+' : c.unread}</bdi><span className="sr"> {t('cUnreadMessages')}</span></span>}
          </span>
        </span>
      </Link>
      {menu && <Dialog title={c.title} onClose={() => setMenu(false)} className="c-info">
        <div className="c-quick">{[
          ...(c.unread > 0 && m ? [{ id: 'read', label: t('cMarkRead'), Icon: ReadAll, run: () => markRead(c, m.createdAt) }] : []),
          ...(c.type === 'dm' && c.partner ? [{ id: 'who', label: t('cOpenProfile'), Icon: UserRound, run: () => openPerson({ uid: c.partner!, name: c.title }) }] : []),
          { id: 'pin', label: t(c.pinned ? 'cUnpinChat' : 'cPinChat'), Icon: c.pinned ? PinOff : Pin, run: () => setFlag(c.key, 'pinned', !c.pinned) },
          { id: 'mute', label: t(c.muted ? 'cUnmute' : 'cMute'), Icon: c.muted ? Bell : BellOff, run: () => setFlag(c.key, 'muted', !c.muted) },
          { id: 'archive', label: t(c.archived ? 'cUnarchive' : 'cArchive'), Icon: c.archived ? ArchiveRestore : Archive, run: () => setFlag(c.key, 'archived', !c.archived) },
        ].map(({ id, label, Icon, run }) => <button key={id} type="button" onClick={() => { setMenu(false); run(); }}><Icon size={20} aria-hidden /><span>{label}</span></button>)}</div>
      </Dialog>}
    </li>
  );
}
