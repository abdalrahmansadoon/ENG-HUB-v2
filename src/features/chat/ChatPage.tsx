import Logo from '../../ui/Logo';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDoc, useSession } from '../../data/context';
import type { Profile } from '../../data/types';
import { convKey, convPath, convRoute, partnerFromId } from '../../lib/chat';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useMediaQuery } from '../../ui/useMediaQuery';
import ChatList from './ChatList';
import { useChat, type Conv } from './ChatProvider';
import Conversation from './Conversation';

/** على الهاتف: القائمة ثم المحادثة. على الشاشات الأوسع: الاثنتان معاً. */
export default function ChatPage() {
  const { roomId, chatId } = useParams();
  const navigate = useNavigate();
  const desktop = useMediaQuery('(min-width: 901px)');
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
  useEffect(() => {
    if (!id && desktop && !loading && all.length) {
      const first = all.find((c) => c.type === 'subject' && !c.archived) ?? all.find((c) => !c.archived) ?? all[0];
      navigate(convRoute(first.kind, first.id), { replace: true });
    }
  }, [id, desktop, loading, all, navigate]);

  return (
    <>
    <header className="page-head c-pagehead"><h1>{t('chat')}</h1><p>{t('eChatSub')}</p></header>
    <div className={['c-app', id && 'is-open'].filter(Boolean).join(' ')}>
      <ChatList active={conv?.key} open={!!id} />
      <div className="c-main">
        {!id ? <div className="c-welcome"><Logo size={72} /><p><strong>{t('cPick')}</strong></p><p className="muted">{t('cPickHint')}</p></div>
          : conv ? <Conversation key={conv.key} conv={conv} />
            : loading || (partner && profile.loading) ? <Status loading />
              : <Empty page title={t(chatId && rules7Old ? 'rules7Chat' : 'notFound')}><Link to="/chat" className="btn">{t('cBackToChats')}</Link></Empty>}
      </div>
    </div>
    </>
  );
}
