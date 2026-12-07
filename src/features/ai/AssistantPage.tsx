import { History, Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { aiConfigured } from '../../lib/ai';
import type { AiChat } from '../../lib/aiChats';
import { Dialog, Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { AskAiPanel } from './AskAi';
import ChatList from './ChatList';
import { useAiChats } from './useAiChats';
import { useAiSettings } from './useAiSettings';

/** المساعد العام: أسئلة عن المنهج، مع سجل المحادثات (عمود جانبي على الشاشة الواسعة، ونافذة على الهاتف). */
export default function AssistantPage() {
  const { t } = usePrefs();
  const settings = useAiSettings();
  const store = useAiChats();
  const [open, setOpen] = useState<AiChat | null>(null);
  const [round, setRound] = useState(0);
  const [current, setCurrent] = useState('');
  const [history, setHistory] = useState(false);
  const onChat = useCallback((id: string) => setCurrent(id), []);
  const title = <PageHead title={t('aiAssistant')} />;
  if (!aiConfigured) return <>{title}<Empty title={t('aiUnavailable')} /></>;
  if (settings.loading) return <>{title}<Status loading /></>;
  if (!settings.enabled) return <>{title}<Empty title={t('ai_disabled')}>{settings.notice && <p>{settings.notice}</p>}</Empty></>;
  const start = () => { setOpen(null); setRound((n) => n + 1); setHistory(false); };
  const show = (chat: AiChat) => { setOpen(chat); setHistory(false); };
  const remove = async (chat: AiChat) => { await store.remove(chat.id); if (chat.id === current) start(); };
  const list = <ChatList chats={store.chats} current={current} onOpen={show} onRemove={remove} />;
  return (
    <>
      <PageHead title={t('aiAssistant')}>
        <div className="ai-head-actions">
          <button type="button" className="btn small ai-history-btn" aria-haspopup="dialog" onClick={() => setHistory(true)}><History size={18} aria-hidden />{t('aiHistory')}</button>
          <button type="button" className="btn small tonal" onClick={start}><Plus size={18} aria-hidden />{t('aiNewChat')}</button>
        </div>
      </PageHead>
      <div className="ai-page">
        <aside className="ai-side card pad" aria-label={t('aiHistory')}>
          <h2>{t('aiHistory')}</h2>
          {store.error ? <Status error={store.error} /> : store.loading ? <Status loading /> : list}
        </aside>
        <section className="ai-main"><AskAiPanel key={open?.id ?? `new${round}`} store={store} initial={open} autoFocus onChat={onChat} /></section>
      </div>
      {history && <Dialog title={t('aiHistory')} onClose={() => setHistory(false)}>{list}</Dialog>}
    </>
  );
}
