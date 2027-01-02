import { NIcon } from '../../ui/brandIcons';
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { aiConfigured } from '../../lib/ai';
import type { AiChat } from '../../lib/aiChats';
import { Empty, PageHead, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import AiMark from './AiMark';
import { AskAiPanel } from './AskAi';
import ChatList from './ChatList';
import { useAiChats } from './useAiChats';
import { useAiSettings } from './useAiSettings';

/** صفحة نبراس: محادثة كاملة الشاشة، وسجل المحادثات عمود جانبي يُطوى على الشاشة الواسعة ونافذة على الهاتف. */
export default function AssistantPage() {
  const { t, lang } = usePrefs();
  const [params, setParams] = useSearchParams();
  const settings = useAiSettings();
  const store = useAiChats();
  const [open, setOpen] = useState<AiChat | null>(null);
  const [round, setRound] = useState(0);
  const [current, setCurrent] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const onChat = useCallback((id: string) => setCurrent(id), []);
  const title = <PageHead title={t('aiAssistant')} />;
  if (!aiConfigured) return <>{title}<Empty title={t('aiUnavailable')} /></>;
  if (settings.loading) return <>{title}<Status loading /></>;
  if (!settings.enabled) return <>{title}<Empty title={t('ai_disabled')}>{settings.notice && <p>{settings.notice}</p>}</Empty></>;
  const history = params.get('history') === '1';
  const goChat = () => { const next = new URLSearchParams(params); next.delete('history'); setParams(next, { replace: true }); };
  const start = () => { setOpen(null); setRound((n) => n + 1); goChat(); };
  const show = (chat: AiChat) => { setOpen(chat); goChat(); };
  const remove = async (chat: AiChat) => { await store.remove(chat.id); if (chat.id === current) start(); };
  const list = (icon: 'mark' | 'chat') => <ChatList icon={icon} chats={store.chats} current={current} onOpen={show} onRemove={remove} onRename={store.rename} />;
  const cap = settings.perUser ?? 40;
  const used = left === null ? null : Math.max(0, Math.min(cap, cap - left));
  const remaining = used === null ? null : cap - used;
  if (history) return (
    <div className="g3-page">
      <header className="page-head">
        <div><p className="crumbs">{t('g3AiCrumb')} / {t('aiName')}</p><h1>{t('g3AiHistTitle')}</h1><p className="sub">{t('g3AiHistSub')}</p></div>
        <div className="tools"><button type="button" className="btn primary" onClick={start}><NIcon name="plus" size={18} aria-hidden />{t('g3NewChat')}</button></div>
      </header>
      <section className="card g3-ai-hist">
        <div className="g3-ai-hist-head"><AiMark size="m" /><h2>{t('aiName')}</h2></div>
        {store.error ? <Status error={store.error} /> : store.loading ? <Status loading /> : list('chat')}
      </section>
    </div>
  );
  return (
    <div className="ai-app">
      <div className="ai-page">
        <aside className="ai-side" aria-label={t('aiHistory')}>
          <div className="ai-side-head"><h1 className="ai-side-title">{t('g3AiChats')}</h1>
            <button type="button" className="icon-btn ai-side-new" aria-label={t('aiNewChat')} title={t('aiNewChat')} onClick={start}><NIcon name="plus" size={20} aria-hidden /></button></div>
          {store.error ? <Status error={store.error} /> : store.loading ? <Status loading /> : list('mark')}
          <div className="ai-points">
            <h2>{t('g3AiLeft')}</h2>
            <b className="num"><bdi>{remaining === null ? cap : remaining} / {cap}</bdi></b>
            <div className="ai-points-bar" role="img" aria-label={used === null ? t('eAiPoints') : t('eAiPointsOf').replace('{a}', String(used)).replace('{b}', String(cap))}><i style={{ inlineSize: `${used === null ? 0 : (1 - used / cap) * 100}%` }} /></div>
          </div>
        </aside>
        <section className="ai-main"><AskAiPanel key={open?.id ?? `new${round}`} store={store} initial={open} autoFocus titled onBalance={setLeft} onChat={onChat}
          lead={<Link to="/assistant?history=1" className="icon-btn plain ai-phone ai-back" aria-label={t('aiHistory')} title={t('aiHistory')}><NIcon name={lang === 'ar' ? 'arrow-right' : 'arrow-left'} size={20} aria-hidden /></Link>}
          trail={<button type="button" className="icon-btn ai-phone" aria-label={t('aiNewChat')} title={t('aiNewChat')} onClick={start}><NIcon name="plus" size={20} aria-hidden /></button>} /></section>
      </div>
    </div>
  );
}
