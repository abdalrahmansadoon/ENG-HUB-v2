import { Link, useParams } from 'react-router-dom';
import { useSession } from '../../data/context';
import { Empty, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import ChatList from './ChatList';
import { useChat } from './ChatProvider';
import Conversation from './Conversation';

/** على الهاتف: القائمة ثم المحادثة. على الشاشات الأوسع: الاثنتان معاً. */
export default function ChatPage() {
  const { roomId, chatId } = useParams();
  const { list, loading } = useChat();
  const { rules7Old } = useSession();
  const { t } = usePrefs();
  const kind = chatId ? 'chat' : 'room';
  const id = chatId ?? roomId;
  const conv = list.find((c) => c.kind === kind && c.id === id);
  return (
    <div className={id ? 'c-app is-open' : 'c-app'}>
      <ChatList active={conv?.key} open={!!id} />
      <div className="c-main">
        {!id ? <div className="c-welcome"><img src="./icon.svg" alt="" width="72" height="72" /><p><strong>{t('cPick')}</strong></p><p className="muted">{t('cPickHint')}</p></div>
          : conv ? <Conversation key={conv.key} conv={conv} />
            : loading ? <Status loading />
              : <Empty page title={t(chatId && rules7Old ? 'rules7Chat' : 'notFound')}><Link to="/chat" className="btn">{t('cBackToChats')}</Link></Empty>}
      </div>
    </div>
  );
}
