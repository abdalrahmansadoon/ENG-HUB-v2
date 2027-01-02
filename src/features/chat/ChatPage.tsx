import { NIcon } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDoc, useSession } from '../../data/context';
import type { Profile } from '../../data/types';
import { convKey, convPath, partnerFromId } from '../../lib/chat';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ChatList from './ChatList';
import { useChat, type Conv } from './ChatProvider';
import Conversation from './Conversation';
import NewChat from './NewChat';

const FOLDED = 'enghub.chat.folded';
const readFolded = () => { try { return localStorage.getItem(FOLDED) === '1'; } catch { return false; } };

/** على الهاتف: القائمة ثم المحادثة. على الشاشات الأوسع: الاثنتان معاً، ويمكن طي القائمة. */
export default function ChatPage() {
  const { roomId, chatId } = useParams();
  const { all, loading } = useChat();
  const { user, rules7, rules7Old } = useSession();
  const { t } = usePrefs();
  const kind = chatId ? 'chat' : 'room';
  const id = chatId ?? roomId;
  const found = all.find((c) => c.kind === kind && c.id === id);
  // محادثة خاصة لم يُرسل فيها شيء: لا مستند لها، فنبنيها من ملف الطرف الآخر.
  const partner = !found && !loading && rules7 && chatId ? partnerFromId(chatId, user.uid) : null;
  const profile = useDoc<Profile>(partner ? `profiles/${partner}` : null);
  const [opened] = useState(Date.now);
  const draft: Conv | undefined = chatId && partner && profile.data ? {
    key: convKey('chat', chatId), kind: 'chat', id: chatId, path: convPath('chat', chatId), type: 'dm', draft: true,
    title: profile.data.name, photo: profile.data.photoURL, partner, lastAt: 0, unread: 0, readAt: opened, muted: false, pinned: false, archived: false,
  } : undefined;
  const conv = found ?? draft;

  const [creating, setCreating] = useState(false);
  const [folded, setFolded] = useState(readFolded);
  const fold = (next: boolean) => {
    setFolded(next);
    try { localStorage.setItem(FOLDED, next ? '1' : ''); } catch { /* التخزين غير متاح */ }
    // التركيز ينتقل إلى الزر الذي يعكس ما حدث.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(next ? '[data-unfold]' : '[data-fold]')?.focus());
  };

  return (
    <>
    <div className={['g3-c-app', id && 'is-open', id && folded && 'is-folded'].filter(Boolean).join(' ')}>
    {/* بلا محادثة مفتوحة: صفحة قائمة بترويسة وبطاقة؛ ومعها تصير القائمة عموداً جانبياً */}
    {!id && <header className="page-head g3-c-pagehead">
      <div><p className="crumbs">{t('g0Connect')} / {t('aNavChat')}</p><h1>{t('chat')}</h1><p className="sub">{t('eChatSub')}</p></div>
      {rules7 && <div className="tools"><button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setCreating(true)}><NIcon name="plus" size={18} aria-hidden />{t('cNew')}</button></div>}
    </header>}
      <ChatList active={conv?.key} open={!!id} onFold={conv ? () => fold(true) : undefined} onNew={rules7 ? () => setCreating(true) : undefined} />
      <div className="g3-c-main">
        {!id ? null
          : conv ? <Conversation key={conv.key} conv={conv} onUnfold={folded ? () => fold(false) : undefined} />
            : loading || (partner && profile.loading) ? <Status loading />
              : <Empty page title={t(chatId && rules7Old ? 'rules7Chat' : 'notFound')}><Link to="/chat" className="btn">{t('cBackToChats')}</Link></Empty>}
      </div>
    </div>
    {creating && <NewChat onClose={() => setCreating(false)} />}
    </>
  );
}
