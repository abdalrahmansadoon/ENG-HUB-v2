import { History, PanelRight, Plus } from '../../ui/brandIcons';
import { useCallback, useState } from 'react';
import { aiConfigured } from '../../lib/ai';
import type { AiChat } from '../../lib/aiChats';
import { BackLink, Dialog, Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import AiMark from './AiMark';
import { AskAiPanel } from './AskAi';
import ChatList from './ChatList';
import { useAiChats } from './useAiChats';
import { useAiSettings } from './useAiSettings';

/** صفحة نبراس: محادثة كاملة الشاشة، وسجل المحادثات عمود جانبي يُطوى على الشاشة الواسعة ونافذة على الهاتف. */
export default function AssistantPage() {
  const { t } = usePrefs();
  const settings = useAiSettings();
  const store = useAiChats();
  const [open, setOpen] = useState<AiChat | null>(null);
  const [round, setRound] = useState(0);
  const [current, setCurrent] = useState('');
  const [history, setHistory] = useState(false);
  // طيّ السجل على الشاشة الواسعة يُتذكّر.
  const [side, setSide] = useState(() => { try { return localStorage.getItem('enghub.ai.side') !== 'closed'; } catch { return true; } });
  const toggleSide = () => setSide((v) => { try { localStorage.setItem('enghub.ai.side', v ? 'closed' : 'open'); } catch { /* التخزين محجوب */ } return !v; });
  const onChat = useCallback((id: string) => setCurrent(id), []);
  const title = <PageHead title={t('aiAssistant')} />;
  if (!aiConfigured) return <>{title}<Empty title={t('aiUnavailable')} /></>;
  if (settings.loading) return <>{title}<Status loading /></>;
  if (!settings.enabled) return <>{title}<Empty title={t('ai_disabled')}>{settings.notice && <p>{settings.notice}</p>}</Empty></>;
  const start = () => { setOpen(null); setRound((n) => n + 1); setHistory(false); };
  const show = (chat: AiChat) => { setOpen(chat); setHistory(false); };
  const remove = async (chat: AiChat) => { await store.remove(chat.id); if (chat.id === current) start(); };
  const list = <ChatList chats={store.chats} current={current} onOpen={show} onRemove={remove} onRename={store.rename} />;
  return (
    <div className="ai-app" data-side={side ? 'open' : 'closed'}>
      <header className="ai-top">
        <span className="ai-back"><BackLink to="/more" /></span>
        <button type="button" className="icon-btn plain ai-side-toggle" aria-pressed={side} aria-label={t('aiToggleSide')} title={t('aiToggleSide')} onClick={toggleSide}><PanelRight size={22} aria-hidden /></button>
        <h1><AiMark size="s" />{t('aiName')}</h1>
        <div className="ai-head-actions">
          <button type="button" className="icon-btn plain ai-history-btn" aria-haspopup="dialog" aria-label={t('aiHistory')} title={t('aiHistory')} onClick={() => setHistory(true)}><History size={22} aria-hidden /></button>
          <button type="button" className="btn small tonal ai-new" aria-label={t('aiNewChat')} onClick={start}><Plus size={18} aria-hidden /><span className="ai-new-label">{t('aiNewChat')}</span></button>
        </div>
      </header>
      <div className="ai-page">
        <aside className="ai-side" aria-label={t('aiHistory')}>
          <button type="button" className="btn tonal block ai-side-new" onClick={start}><Plus size={18} aria-hidden />{t('aiNewChat')}</button>
          {store.error ? <Status error={store.error} /> : store.loading ? <Status loading /> : list}
        </aside>
        <section className="ai-main"><AskAiPanel key={open?.id ?? `new${round}`} store={store} initial={open} autoFocus onChat={onChat} /></section>
      </div>
      {history && <Dialog title={t('aiHistory')} onClose={() => setHistory(false)} className="ai-history">{list}</Dialog>}
    </div>
  );
}
