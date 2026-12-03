import {
  AtSign, ChevronDown, ChevronUp, Copy, Flag, Forward, Info, Link2, Lock, PanelLeftOpen, PanelRightOpen, Pencil, Pin, PinOff, Reply, Search, Trash2, VolumeX, X, ArrowDown, ArrowLeft, ArrowRight,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useBackend, useCollection, useDoc, useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Message, Mute, Profile } from '../../data/types';
import { canEdit, convRoute, linkParts, readState, rowsOf } from '../../lib/chat';
import { errorKey } from '../../lib/i18n';
import { normalize } from '../../lib/search';
import { useFeedback } from '../../ui/feedback';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { PersonButton } from '../people/Person';
import { useChat, type Conv } from './ChatProvider';
import Composer, { type Draft } from './Composer';
import ConvAvatar from './ConvAvatar';
import { dayLabel, summary } from './format';
import InfoPanel from './InfoPanel';
import MessageBubble from './MessageBubble';
import MessageMenu, { type Action } from './MessageMenu';
import Picker from './Picker';
import ReportDialog from './ReportDialog';
import { useSend } from './send';

const PAGE = 60;

export default function Conversation({ conv, onUnfold }: { conv: Conv; onUnfold?(): void }) {
  const store = useStore();
  const { demo } = useBackend();
  const { user, can, rules7 } = useSession();
  const me = user.uid;
  const { t, lang } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const log = useLog();
  const send = useSend();
  const navigate = useNavigate();
  const { markRead, openDm } = useChat();
  const moderator = can('chat');
  const chat = conv.chat;
  const isChat = conv.kind === 'chat';
  const manages = isChat ? chat?.admins.includes(me) === true : moderator;
  const canPin = isChat ? !!chat && (chat.type === 'dm' || manages) : moderator;

  const [count, setCount] = useState(PAGE);
  const path = `${conv.path}/messages`;
  const query = useCollection<Message>(conv.draft ? null : path, { orderBy: ['createdAt', 'desc'], limit: count, pending: true, retry: isChat ? 6 : 0 });
  // نبقي الرسائل ظاهرة أثناء تحميل الأقدم منها.
  const [kept, setKept] = useState<Message[]>([]);
  if (!query.loading && kept !== query.data) setKept(query.data);
  const list = [...(query.loading ? kept : query.data)].reverse();
  const newest = list.at(-1);
  const more = !query.loading && list.length >= count;

  const mute = useDoc<Mute>(`mutes/${me}`);
  const locked = !isChat && conv.room?.locked === true;
  const blocked = mute.data && (isChat || !moderator) ? 'cMutedHere' : locked && !moderator ? 'locked' : null;

  // فاصل "رسائل جديدة" يثبت حيث كانت القراءة عند فتح المحادثة.
  const [mark, setMark] = useState<number | null | undefined>(undefined);
  if (mark === undefined && conv.readAt !== null && !query.loading) setMark(conv.readAt);
  const rows = rowsOf(list, me, mark ?? null);
  // صور المرسلين في الغرف والمجموعات.
  const profiles = useCollection<Profile>(conv.type === 'dm' ? null : 'profiles');
  const photos = new Map(profiles.data.map((p) => [p.id, p.photoURL]));

  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [reporting, setReporting] = useState<Message | null>(null);
  const [info, setInfo] = useState(false);

  /* ───── التمرير ───── */
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const placed = useRef(false);
  const [away, setAway] = useState(false);
  const before = useRef({ first: '', height: 0 });
  const toBottom = () => { stick.current = true; setAway(false); const el = box.current; if (el) el.scrollTop = el.scrollHeight; };
  const onScroll = () => {
    const el = box.current!;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stick.current = near;
    setAway(!near);
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !list.length || mark === undefined) return;
    if (!placed.current) {
      placed.current = true;
      const divider = el.querySelector<HTMLElement>('.c-unread');
      if (divider) { el.scrollTop = divider.offsetTop - 48; onScroll(); } else el.scrollTop = el.scrollHeight;
    } else if (stick.current) el.scrollTop = el.scrollHeight;
    // حُملت رسائل أقدم فوق ما يقرؤه: نبقيه في مكانه.
    else if (before.current.first && before.current.first !== list[0].id) el.scrollTop += el.scrollHeight - before.current.height;
    before.current = { first: list[0].id, height: el.scrollHeight };
  }, [list[0]?.id, newest?.id, list.length, mark]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // الصور وكبر حقل الكتابة يغيران الارتفاع.
    const watch = new ResizeObserver(() => { if (stick.current && placed.current && box.current) box.current.scrollTop = box.current.scrollHeight; });
    if (box.current) watch.observe(box.current);
    if (inner.current) watch.observe(inner.current);
    return () => watch.disconnect();
  }, []);

  /* ───── القراءة ───── */
  const [visible, setVisible] = useState(document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const lastFromOthers = [...list].reverse().find((m) => m.uid !== me && !m.pending)?.createdAt ?? 0;
  useEffect(() => {
    if (visible && !away && placed.current && lastFromOthers) markRead(conv, lastFromOthers);
  }, [visible, away, lastFromOthers, conv.readAt, mark]); // eslint-disable-line react-hooks/exhaustive-deps
  const unseen = away ? conv.unread : 0;

  /* ───── الانتقال إلى رسالة ───── */
  const [flash, setFlash] = useState('');
  const [target, setTarget] = useState('');
  useEffect(() => {
    if (!target || query.loading) return;
    const el = box.current?.querySelector(`[data-id="${CSS.escape(target)}"]`);
    if (el) {
      stick.current = false;
      el.scrollIntoView({ block: 'center' });
      setFlash(target); setTarget(''); onScroll();
    } else if (more && count < 600) setCount(count + 180);
    else { setTarget(''); toast('cNotLoaded', true); }
  }, [target, query.loading, list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(''), 1600);
    return () => clearTimeout(id);
  }, [flash]);

  /* ───── البحث ───── */
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState('');
  const [at, setAt] = useState(0);
  const wanted = normalize(term.trim());
  // الأحدث أولاً.
  const matches = searching && wanted ? list.filter((m) => normalize(`${m.text} ${m.fileName ?? ''} ${m.refTitle ?? ''}`).includes(wanted)).reverse() : [];
  const current = matches[Math.min(at, matches.length - 1)];
  useEffect(() => { setAt(0); }, [wanted]);
  useEffect(() => { if (current) setTarget(current.id); }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const closeSearch = () => { setSearching(false); setTerm(''); setAt(0); };
  const searchButton = useRef<HTMLButtonElement>(null);

  /* ───── الإجراءات ───── */
  const quoteOf = (m: Message) => summary(m, t).slice(0, 140);
  const onSend = (draft: Draft) => {
    const quoted = reply;
    setReply(null); setMark(null);
    toBottom();
    const sent = send(conv.path, {
      ...draft,
      replyTo: quoted ? `${quoted.name}: ${quoteOf(quoted)}`.slice(0, 200) : '',
      replyId: rules7 ? quoted?.id : undefined,
    });
    return sent.catch((e) => { console.error(e); toast(errorKey(e), true); throw e; });
  };
  const react = (m: Message, emoji: string) => run(() =>
    store.setMany([[`${path}/${m.id}`, { reactions: { [me]: m.reactions?.[me] === emoji ? '' : emoji } }]], { merge: true }));
  const setPin = (m: Message | null) => run(() => store.setMany([[conv.path, {
    pinId: m?.id ?? '', pinText: m ? quoteOf(m) : '', pinName: m?.name ?? '',
  }]], { merge: true }));
  const remove = async (m: Message) => {
    if (!await confirm('cConfirmDelete')) return;
    if (!await run(() => store.remove(`${path}/${m.id}`))) return;
    if (pin?.pinId === m.id && canPin) void setPin(null);
    if (editing?.id === m.id) setEditing(null);
    if (!isChat && m.uid !== me) log('chat.delete', `${m.name}: ${m.text}`);
  };
  const actionsFor = (m: Message): Action[] => {
    const own = m.uid === me;
    // قائمة المتصفح ممنوعة، فنسخ الرابط من هنا.
    const link = linkParts(m.text).find((p) => p.url)?.url ?? (m.fileUrl || m.imageUrl || '');
    const all: (Action | false)[] = [
      !blocked && { id: 'reply', label: t('reply'), icon: <Reply size={18} className="flip" />, run: () => { setEditing(null); setReply(m); } },
      !!m.text && { id: 'copy', label: t('cCopy'), icon: <Copy size={18} />, run: () => { void run(() => navigator.clipboard.writeText(m.text), 'cCopied'); } },
      !!link && link !== m.text && { id: 'link', label: t('cCopyLink'), icon: <Link2 size={18} />, run: () => { void run(() => navigator.clipboard.writeText(link), 'cCopied'); } },
      rules7 && { id: 'forward', label: t('cForward'), icon: <Forward size={18} className="flip" />, run: () => setForwarding(m) },
      rules7 && canPin && (pin?.pinId === m.id
        ? { id: 'unpin', label: t('cUnpin'), icon: <PinOff size={18} />, run: () => { void setPin(null); } }
        : { id: 'pin', label: t('cPin'), icon: <Pin size={18} />, run: () => { void setPin(m); } }),
      rules7 && !blocked && !m.pending && canEdit(m, me) && { id: 'edit', label: t('edit'), icon: <Pencil size={18} />, run: () => { setReply(null); setEditing(m); } },
      rules7 && !own && conv.type !== 'dm' && { id: 'direct', label: t('cDirectTo'), icon: <AtSign size={18} />, run: () => navigate(convRoute('chat', openDm(m.uid))) },
      rules7 && !own && { id: 'report', label: t('cReport'), icon: <Flag size={18} />, run: () => setReporting(m) },
      moderator && !own && { id: 'mute', label: t('cMuteAuthor'), icon: <VolumeX size={18} />, danger: true, run: async () => {
        if (await confirm('confirmMute') && await run(() => store.set(`mutes/${m.uid}`, { name: m.name }), 'saved')) log('chat.mute', m.name);
      } },
      (own || manages) && { id: 'delete', label: t(own ? 'delete' : 'cDeleteAll'), icon: <Trash2 size={18} />, danger: true, run: () => { void remove(m); } },
    ];
    return all.filter((a): a is Action => !!a);
  };

  const pin = chat ?? conv.room;
  const open = menu && list.find((m) => m.id === menu.id);
  const named = conv.type !== 'dm';
  const subtitle = conv.type === 'general' ? t('cSubEveryone') : conv.type === 'subject' ? t('cSubSubject')
    : conv.type === 'dm' ? t('cSubDm') : `${t('cMembersCount')}: ${chat!.members.length}`;
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  const Unfold = lang === 'ar' ? PanelRightOpen : PanelLeftOpen;

  return (
    <div className="c-conv">
      <header className="c-head mat">
        {searching ? (
          <div className="c-search" role="search" onKeyDown={(e) => { if (e.key === 'Escape') { closeSearch(); requestAnimationFrame(() => searchButton.current?.focus()); } }}>
            <button type="button" className="icon-btn plain" aria-label={t('cCloseSearch')} onClick={() => { closeSearch(); requestAnimationFrame(() => searchButton.current?.focus()); }}><X size={20} /></button>
            <h1 className="sr">{conv.title}</h1>
            <input type="search" autoFocus aria-label={t('cSearchIn')} placeholder={t('cSearchIn')} value={term} onChange={(e) => setTerm(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && matches.length) { e.preventDefault(); setAt((Math.min(at, matches.length - 1) + 1) % matches.length); } }} />
            <span className="c-count" role="status">{wanted && (matches.length ? <><bdi>{Math.min(at, matches.length - 1) + 1}</bdi> {t('of')} <bdi>{matches.length}</bdi></> : <bdi>0</bdi>)}</span>
            <button type="button" className="icon-btn plain" aria-label={t('cPrevMatch')} disabled={!matches.length || at >= matches.length - 1} onClick={() => setAt(at + 1)}><ChevronUp size={20} /></button>
            <button type="button" className="icon-btn plain" aria-label={t('cNextMatch')} disabled={!matches.length || at <= 0} onClick={() => setAt(at - 1)}><ChevronDown size={20} /></button>
          </div>
        ) : (
          <>
            <Link to="/chat" className="icon-btn plain c-back" aria-label={t('cBackToChats')}><Back size={20} aria-hidden /></Link>
            {onUnfold && <button type="button" data-unfold className="icon-btn plain c-wide" aria-label={t('cShowList')} title={t('cShowList')} onClick={onUnfold}><Unfold size={20} aria-hidden /></button>}
            {conv.partner ? <PersonButton uid={conv.partner} name={conv.title} className="c-head-person"><ConvAvatar conv={conv} /></PersonButton> : <ConvAvatar conv={conv} />}
            <div className="c-title">
              <h1>{conv.partner ? <PersonButton uid={conv.partner} name={conv.title}><bdi>{conv.title}</bdi></PersonButton>
                : <button type="button" onClick={() => setInfo(true)}><bdi>{conv.title}</bdi></button>}</h1>
              <p>{locked && <Lock size={13} aria-label={t('cLockedRoom')} />}{subtitle}</p>
            </div>
            <button ref={searchButton} type="button" className="icon-btn plain" aria-label={t('cSearchIn')} onClick={() => setSearching(true)}><Search size={20} aria-hidden /></button>
            <button type="button" className="icon-btn plain" aria-label={t('cInfo')} aria-haspopup="dialog" onClick={() => setInfo(true)}><Info size={21} aria-hidden /></button>
          </>
        )}
      </header>

      {searching && wanted && !matches.length && !query.loading && <p className="c-note" role="status">{t('cNoMatch')}
        {more && <button type="button" className="text-btn" onClick={() => setCount(count + 200)}>{t('cOlderSearch')}</button>}</p>}

      {pin?.pinId && <div className="c-pinned">
        <Pin size={17} aria-hidden />
        <button type="button" onClick={() => setTarget(pin.pinId!)}><strong>{t('cPinned')}</strong><span><bdi>{pin.pinName}</bdi>: <bdi>{pin.pinText}</bdi></span></button>
        {rules7 && canPin && <button type="button" className="icon-btn plain" aria-label={t('cUnpin')} onClick={() => setPin(null)}><X size={17} /></button>}
      </div>}

      <div className="c-wall">
        <div className="c-msgs" ref={box} onScroll={onScroll}>
          <div ref={inner} className="c-thread" role="log" aria-label={t('cMessages')}>
            <Status loading={query.loading && !list.length} error={query.error} />
            {!query.loading && !query.error && !list.length && <p className="c-empty">{t('noMessages')}</p>}
            {more && <button type="button" className="c-older" onClick={() => { stick.current = false; setAway(true); setCount(count + PAGE); }}>{t('older')}</button>}
            {rows.map((row) => {
              if (row.type === 'day') return <h2 key={row.id} className="c-day"><span>{dayLabel(row.at, lang, t)}</span></h2>;
              if (row.type === 'unread') return <p key={row.id} className="c-unread"><span>{t('cNewMessages')}</span></p>;
              const m = row.m;
              const tick = m.uid !== me ? undefined : m.pending ? 'pending' : !chat ? 'sent' : ({ all: 'read', some: 'some', none: 'sent' } as const)[readState(chat, me, m.createdAt)];
              return <MessageBubble key={m.id} m={m} me={me} first={row.first} last={row.last} named={named} photo={photos.get(m.uid)} tick={tick} flash={flash === m.id}
                onMenu={(anchor) => setMenu({ id: m.id, anchor })} onQuote={setTarget}
                onReply={blocked ? undefined : () => { setEditing(null); setReply(m); }}
                onReact={rules7 && !blocked ? (emoji) => react(m, emoji) : undefined} />;
            })}
          </div>
        </div>
        {away && <button type="button" className="c-down" aria-label={unseen ? `${t('cToBottom')}: ${unseen} ${t('cUnreadMessages')}` : t('cToBottom')} onClick={toBottom}>
          <ArrowDown size={20} aria-hidden />{unseen > 0 && <bdi className="c-count-badge" aria-hidden="true">{unseen}</bdi>}</button>}
      </div>

      {blocked ? <p className="c-blocked"><Lock size={16} aria-hidden />{t(blocked)}</p> : (
        <Composer draftKey={`enghub.draft:${me}:${conv.key}`} canAttach={!demo && rules7}
          people={conv.type === 'dm' ? [] : profiles.data.filter((p) => p.id !== me && (!chat || chat.members.includes(p.id))).map((p) => ({ id: p.id, name: p.name }))}
          reply={reply && { name: reply.name, text: quoteOf(reply) }}
          editing={editing && { id: editing.id, text: editing.text, media: !!(editing.imageUrl || editing.fileUrl) }}
          onCancelReply={() => setReply(null)} onCancelEdit={() => setEditing(null)}
          onSend={onSend}
          onSaveEdit={(text) => {
            const m = editing!;
            setEditing(null);
            if (text !== m.text) void run(() => store.update(`${path}/${m.id}`, { text, editedAt: NOW }));
          }} />
      )}

      {open && <MessageMenu anchor={menu!.anchor} own={open.uid === me} quote={`${open.name}: ${quoteOf(open)}`} mine={open.reactions?.[me] ?? ''}
        actions={actionsFor(open)} onReact={rules7 && !blocked ? (emoji) => react(open, emoji) : undefined} onClose={() => setMenu(null)} />}
      {forwarding && <Picker title={t('cForwardTo')} onClose={() => setForwarding(null)} onPick={async (to) => {
        const m = forwarding;
        setForwarding(null);
        const sent = await run(() => send(to.path, {
          text: m.text, imageUrl: m.imageUrl, fileUrl: m.fileUrl, fileName: m.fileName, ref: m.ref, refTitle: m.refTitle, forwarded: true,
        }), 'cSentTo');
        if (sent) navigate(convRoute(to.kind, to.id));
      }} />}
      {reporting && <ReportDialog message={reporting} kind={conv.kind} chatId={conv.id} onClose={() => setReporting(null)} />}
      {info && <InfoPanel conv={conv} messages={list} onClose={() => setInfo(false)} onSearch={() => { setInfo(false); setSearching(true); }} />}
    </div>
  );
}
