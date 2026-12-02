import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useCollection, useDoc, useSession, useStore } from '../../data/context';
import { NOW, type Data } from '../../data/store';
import type { Chat, Message, Profile, Room } from '../../data/types';
import { convKey, convPath, dmId, dmMembers, partnerFromId, partnerOf, sortConversations, unreadCount, type Kind } from '../../lib/chat';
import { clearNotices } from '../../lib/push';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { useChatState } from './useChatState';

export interface Conv {
  key: string; kind: Kind; id: string; path: string;
  type: 'general' | 'subject' | 'dm' | 'group';
  title: string; tone?: number; photo?: string; partner?: string;
  chat?: Chat; room?: Room;
  last?: Message; lastAt: number; unread: number;
  /** حتى أي وقت قُرئت المحادثة، وnull قبل معرفة ذلك */
  readAt: number | null;
  muted: boolean; pinned: boolean; archived: boolean;
  /** محادثة خاصة لم يُرسل فيها شيء، فلا مستند لها بعد */
  draft?: boolean;
}
type Flag = 'muted' | 'pinned' | 'archived';
interface Activity { last?: Message; unread: number; partner?: Profile }
interface Value {
  /** ما يظهر في القائمة */
  list: Conv[];
  /** ومعها المحادثات الخاصة التي لا رسائل فيها */
  all: Conv[];
  loading: boolean; error: Error | null; unreadChats: number;
  /** مفاتيح المحادثات المكتومة، وnull قبل معرفتها */
  muted: string[] | null;
  setFlag(key: string, flag: Flag, on: boolean): void;
  markRead(conv: Conv, at: number): void;
  /** معرف المحادثة الخاصة مع العضو. لا تُنشأ قبل أول رسالة. */
  openDm(uid: string): string;
  /** ينشئ المحادثة الخاصة إن كان المسار لمحادثة لم تُنشأ، قبل أول رسالة فيها */
  ensure(path: string): Promise<void>;
  createGroup(name: string, members: string[], photoURL: string): Promise<string>;
}
const Context = createContext<Value | null>(null);
export const useChat = () => useContext(Context)!;

export function ChatProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const { user, rules7, rules7Old } = useSession();
  const { t } = usePrefs();
  const me = user.uid;
  const subjects = useSubjects();
  const rooms = useCollection<Room>('rooms');
  const chats = useCollection<Chat>(rules7 ? 'chats' : null, { where: ['members', 'array-contains-any', [me]] });
  const { state, patch } = useChatState();
  const [activity, setActivity] = useState<Record<string, Activity>>({});
  const report = useCallback((key: string, value: Activity) => setActivity((a) => ({ ...a, [key]: value })), []);

  const base = useMemo(() => {
    const room = (id: string) => rooms.data.find((r) => r.id === id);
    const make = (kind: Kind, id: string, rest: Pick<Conv, 'type' | 'title'> & Partial<Conv>) => ({ ...rest, kind, id, key: convKey(kind, id), path: convPath(kind, id) });
    return [
      make('room', 'general', { type: 'general', title: t('roomGeneral'), room: room('general') }),
      ...subjects.data.map((s) => make('room', s.id, { type: 'subject', title: subjects.label(s), tone: subjects.tone(s.id), room: room(s.id) })),
      ...chats.data.map((c) => make('chat', c.id, {
        type: c.type, title: c.name, photo: c.photoURL, chat: c, partner: c.type === 'dm' ? partnerOf(c, me) : undefined,
      })),
    ];
  }, [rooms.data, subjects, chats.data, me, t]);

  const readAtOf = useCallback((key: string, chat: Chat | undefined) =>
    (state ? (chat ? chat.reads?.[me] : state.read[key]) ?? state.since : null), [state, me]);

  const all = useMemo(() => {
    const full: Conv[] = base.map((c) => {
      const a = activity[c.key];
      const muted = state?.muted.includes(c.key) ?? false;
      return {
        ...c,
        title: c.type === 'dm' ? a?.partner?.name ?? '…' : c.title,
        photo: c.type === 'dm' ? a?.partner?.photoURL : c.photo,
        last: a?.last, unread: a?.unread ?? 0, lastAt: a?.last?.createdAt ?? (c.chat?.createdAt ?? 0),
        readAt: readAtOf(c.key, c.chat), muted, pinned: state?.pinned.includes(c.key) ?? false, archived: state?.archived.includes(c.key) ?? false,
      };
    });
    return sortConversations(full, state?.pinned ?? []);
  }, [base, activity, state, readAtOf]);
  // المحادثة الخاصة تظهر بعد أول رسالة فيها، عند الطرفين.
  const list = useMemo(() => all.filter((c) => c.type !== 'dm' || c.last), [all]);

  const setFlag = useCallback((key: string, flag: Flag, on: boolean) => {
    if (!state) return;
    patch({ [flag]: on ? [...state[flag].filter((k) => k !== key), key].slice(-100) : state[flag].filter((k) => k !== key) });
  }, [state, patch]);

  const markRead = useCallback((conv: Conv, at: number) => {
    // المحادثة أمام العضو: لا يبقى لها إشعار في الشريط.
    void clearNotices(`chat:${conv.key}`);
    if (conv.readAt === null || at <= conv.readAt) return;
    if (conv.chat) // فشل تسجيل القراءة لا يُترك صامتاً: بدونه يبقى المرسل يرى علامة واحدة دون أن يعرف السبب.
    store.setMany([[conv.path, { reads: { [me]: at } }]], { merge: true }).catch((error) => dispatchEvent(new CustomEvent('enghub:write-rejected', { detail: error })));
    else patch({ read: { [conv.key]: at } });
  }, [store, me, patch]);

  const create = useCallback((id: string, data: Data) =>
    store.set(`chats/${id}`, { photoURL: '', reads: {}, pinId: '', pinText: '', pinName: '', createdBy: me, createdAt: NOW, ...data }), [store, me]);
  const chatsRef = useRef(chats.data);
  chatsRef.current = chats.data;
  const openDm = useCallback((uid: string) =>
    chatsRef.current.find((c) => c.type === 'dm' && c.members.includes(uid) && c.members.includes(me))?.id ?? dmId(me, uid), [me]);
  const ensure = useCallback(async (path: string) => {
    const id = /^chats\/([^/]+)$/.exec(path)?.[1];
    const partner = id && partnerFromId(id, me);
    if (!id || !partner || chatsRef.current.some((c) => c.id === id)) return;
    // قد تكون على الخادم ولم تصل نسختها إلى الجهاز: يُرفض إنشاؤها ثانية وتصل الرسالة.
    await create(id, { type: 'dm', name: '', members: dmMembers(me, partner), admins: [] }).catch((e) => console.warn('chat', e));
  }, [me, create]);
  const createGroup = useCallback(async (name: string, members: string[], photoURL: string) => {
    const id = `g_${store.newId()}`;
    await create(id, { type: 'group', name, photoURL, members: [me, ...members.filter((m) => m !== me)], admins: [me] });
    return id;
  }, [store, me, create]);

  const unreadChats = list.filter((c) => c.unread > 0 && !c.muted && !c.archived).length;
  const value: Value = {
    list, all, loading: subjects.loading || chats.loading || (!rules7 && !rules7Old), error: subjects.error ?? chats.error, unreadChats,
    setFlag, markRead, openDm, ensure, createGroup, muted: state?.muted ?? null,
  };
  return (
    <Context.Provider value={value}>
      {base.map((c) => <Watcher key={c.key} id={c.key} path={c.path} me={me} readAt={readAtOf(c.key, c.chat)} partner={c.type === 'dm' ? c.partner : undefined} report={report} />)}
      {children}
    </Context.Provider>
  );
}

/** يتابع آخر رسالة وعدد غير المقروء لمحادثة واحدة، بأقل قراءات من الخادم. */
function Watcher({ id, path, me, readAt, partner, report }: { id: string; path: string; me: string; readAt: number | null; partner?: string; report(key: string, v: Activity): void }) {
  // المحادثة الجديدة قد لا تكون بلغت الخادم بعد.
  const retry = path.startsWith('chats/') ? 6 : 0;
  const latest = useCollection<Message>(`${path}/messages`, { orderBy: ['createdAt', 'desc'], limit: 1, pending: true, retry });
  const profile = useDoc<Profile>(partner ? `profiles/${partner}` : null);
  const last = latest.data[0];
  const fresh = !!last && last.uid !== me && readAt !== null && last.createdAt > readAt;
  const newer = useCollection<Message>(fresh ? `${path}/messages` : null,
    fresh ? { where: ['createdAt', '>', readAt + 1], orderBy: ['createdAt', 'desc'], limit: 100 } : {});
  const unread = fresh ? Math.max(1, unreadCount(newer.data, me, readAt)) : 0;
  const signature = JSON.stringify([last?.id, last?.createdAt, last?.text, last?.pending, unread, profile.data?.name, profile.data?.photoURL]);
  useEffect(() => {
    report(id, { last, unread, partner: profile.data ?? undefined });
    // البصمة تمثل كل ما يظهر في القائمة.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, id, report]);
  return null;
}
