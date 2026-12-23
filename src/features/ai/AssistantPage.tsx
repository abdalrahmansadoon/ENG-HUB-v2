import { History, Plus } from '../../ui/brandIcons';
import { useCallback, useState } from 'react';
import { aiConfigured } from '../../lib/ai';
import type { AiChat } from '../../lib/aiChats';
import { Dialog, Empty, PageHead, Status } from '../../ui/kit';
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
  const [left, setLeft] = useState<number | null>(null);
  const onChat = useCallback((id: string) => setCurrent(id), []);
  const title = <PageHead title={t('aiAssistant')} />;
  if (!aiConfigured) return <>{title}<Empty title={t('aiUnavailable')} /></>;
  if (settings.loading) return <>{title}<Status loading /></>;
  if (!settings.enabled) return <>{title}<Empty title={t('ai_disabled')}>{settings.notice && <p>{settings.notice}</p>}</Empty></>;
  const start = () => { setOpen(null); setRound((n) => n + 1); setHistory(false); };
  const show = (chat: AiChat) => { setOpen(chat); setHistory(false); };
  const remove = async (chat: AiChat) => { await store.remove(chat.id); if (chat.id === current) start(); };
  const list = <ChatList chats={store.chats} current={current} onOpen={show} onRemove={remove} onRename={store.rename} />;
  const cap = settings.perUser ?? 40;
  const used = left === null ? null : Math.max(0, Math.min(cap, cap - left));
  return (
    <>
      <header className="page-head ai-pagehead"><h1>{t('aiName')}</h1><p>{t('eAiSub')}</p></header>
      <div className="ai-app">
        <div className="ai-page">
          <aside className="ai-side" aria-label={t('aiHistory')}>
            <button type="button" className="btn primary block ai-side-new" onClick={start}><Plus size={18} aria-hidden />{t('aiNewChat')}</button>
            <h2 className="ai-side-title">{t('eAiLog')}</h2>
            {store.error ? <Status error={store.error} /> : store.loading ? <Status loading /> : list}
            <div className="ai-points">
              <h2>{t('eAiPoints')}</h2>
              <div className="ai-points-bar" role="img" aria-label={used === null ? t('eAiPoints') : t('eAiPointsOf').replace('{a}', String(used)).replace('{b}', String(cap))}><i style={{ inlineSize: `${used === null ? 0 : (used / cap) * 100}%` }} /></div>
              <small>{used === null ? <><bdi>{cap}</bdi> {t('aiPointsUnit')}</> : <bdi>{t('eAiPointsOf').replace('{a}', String(used)).replace('{b}', String(cap))}</bdi>}</small>
            </div>
          </aside>
          <section className="ai-main">
            <header className="ai-top">
              <div className="ai-top-id"><AiMark size="l" /><div><h1>{t('aiName')}</h1><small>{t('eAiSub')}</small></div></div>
              <div className="ai-head-actions">
                <button type="button" className="icon-btn plain ai-history-btn" aria-haspopup="dialog" aria-label={t('aiHistory')} title={t('aiHistory')} onClick={() => setHistory(true)}><History size={22} aria-hidden /></button>
                <button type="button" className="icon-btn plain ai-new" aria-label={t('aiNewChat')} title={t('aiNewChat')} onClick={start}><Plus size={22} aria-hidden /></button>
              </div>
            </header>
            <AskAiPanel key={open?.id ?? `new${round}`} store={store} initial={open} autoFocus titled onBalance={setLeft} onChat={onChat} />
          </section>
        </div>
        {history && <Dialog title={t('aiHistory')} onClose={() => setHistory(false)} className="ai-history">{list}</Dialog>}
      </div>
    </>
  );
}
