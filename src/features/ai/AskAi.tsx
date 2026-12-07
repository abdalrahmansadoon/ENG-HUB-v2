import { Copy, FileText, History, Plus, RefreshCw, Send, Sparkles, Square } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBackend } from '../../data/context';
import { aiConfigured, aiMessage, AiError, askAi, joinContext } from '../../lib/ai';
import { blankChat, titleOf, type AiChat, type AiMessage } from '../../lib/aiChats';
import { pickPages } from '../../lib/aiContext';
import { defaultModel, modelOf, type AiModelKey } from '../../lib/aiModels';
import { readPdf } from '../../lib/pdfText';
import type { Key } from '../../lib/i18n';
import { useFeedback } from '../../ui/feedback';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import Markdown from './Markdown';
import ModelPicker from './ModelPicker';
import { useAiChats, type ChatStore } from './useAiChats';
import { useAiSettings } from './useAiSettings';
import { usePlatformContext } from './usePlatformContext';

const SUGGESTIONS: Key[] = ['aiExplain', 'aiExample', 'aiSteps'];

/**
 * محادثة مع المساعد تُحفظ في السجل. context ما تراه الصفحة الآن (محاضرة، سؤال، ملاحظة…)؛ about عنوانه في السجل.
 * تبديل الموديل في أي لحظة: الجديد يتسلم المحادثة كاملة (تُرسل مع كل سؤال) ثم يجيب.
 */
export function AskAiPanel({ store, initial, about = '', context, suggestions = SUGGESTIONS, autoFocus, file, onNew, onChat, footer }: {
  store: ChatStore; initial?: AiChat | null; about?: string; context?: string; suggestions?: Key[]; autoFocus?: boolean;
  file?: { name: string; url: string }; onNew?(): void; onChat?(id: string): void; footer?: ReactNode;
}) {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const { auth } = useBackend();
  const settings = useAiSettings();
  const platform = usePlatformContext();
  const [chat, setChat] = useState<AiChat>(() => initial ?? blankChat(about, defaultModel));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [live, setLive] = useState('');
  const [switched, setSwitched] = useState('');
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  // نموذج حجبته الإدارة بعد حفظ المحادثة يُستبدل بأول مسموح.
  const model = settings.first(chat.model as AiModelKey);
  const info = modelOf(model), i = lang === 'en' ? 1 : 0;

  // ملف المحاضرة: يُقرأ عند الطلب فقط (تنزيل الملف)، ثم تُختار منه الصفحات الأقرب لكل سؤال.
  const [pages, setPages] = useState<string[] | null>(null);
  const [reading, setReading] = useState(false);
  const [readFail, setReadFail] = useState(false);
  const readFile = async () => {
    if (!file || reading) return;
    setReading(true); setReadFail(false);
    try { const all = await readPdf(file.url); if (all.some((x) => x.length > 20)) setPages(all); else setReadFail(true); } catch { setReadFail(true); } finally { setReading(false); }
  };

  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }); }, [chat.messages.length, busy, live]);
  useEffect(() => { onChat?.(chat.id); }, [chat.id, onChat]);
  useEffect(() => () => abort.current?.abort(), []);

  const pick = (key: AiModelKey) => {
    if (key === model) return;
    setChat((c) => ({ ...c, model: key }));
    if (chat.messages.length) setSwitched(key);
  };

  /** base = ما قبل السؤال (للإعادة)؛ الافتراضي كل رسائل المحادثة. */
  const send = async (question: string, base: AiMessage[] = chat.messages) => {
    const q = question.trim();
    if (!q || busy) return;
    const asked: AiMessage = { role: 'user', content: q, at: Date.now() };
    const title = chat.title || titleOf(q);
    setChat((c) => ({ ...c, title, messages: [...base, asked] }));
    setText(''); setError(''); setBusy(true); setLive(''); setSwitched('');
    const controller = new AbortController();
    abort.current = controller;
    let partial = '';
    const finish = (content: string, by: string) => {
      const answered: AiMessage = { role: 'assistant', content, model: by, at: Date.now() };
      const next: AiChat = { ...chat, title, model, messages: [...base, asked, answered], updatedAt: answered.at };
      setChat(next);
      store.save(next).catch((e) => { console.error(e); toast('errGeneric', true); });
    };
    try {
      // ترتيب السياق: الصفحة، فمقاطع الملف، فالمنصة؛ فإن قُصّ شيء كان من آخره.
      const full = joinContext([context, pages && `من ملف المحاضرة (${file?.name}):\n${pickPages(pages, q)}`, platform && `بيانات المنصة:\n${platform}`]);
      const history = base.map(({ role, content }) => ({ role, content }));
      const r = await askAi(await auth.token(), { question: q, context: full, history, lang, model }, fetch, (x) => { partial = x; setLive(x); }, controller.signal);
      finish(r.answer, r.model || model);
      setLeft(r.left);
    } catch (e) {
      if (controller.signal.aborted) { if (partial.trim()) finish(`${partial.trim()} …`, model); }
      else setError(e instanceof AiError && e.code === 'disabled' && e.notice ? e.notice : t(aiMessage(e) as Key));
    } finally { setBusy(false); setLive(''); abort.current = null; }
  };

  const regenerate = () => {
    const at = chat.messages.map((m) => m.role).lastIndexOf('user');
    if (at >= 0) void send(chat.messages[at].content, chat.messages.slice(0, at));
  };
  const copy = async (content: string) => {
    try { await navigator.clipboard.writeText(content); toast('aiCopied'); } catch { toast('errGeneric', true); }
  };

  const lastAssistant = chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant' ? chat.messages.length - 1 : -1;
  const empty = !chat.messages.length && !busy;
  return (
    <div className="ai-panel">
      <div className="ai-bar">
        <ModelPicker value={model} onChange={pick} models={settings.models} disabled={busy} />
        {onNew && <button type="button" className="btn small tonal" onClick={onNew}><Plus size={18} aria-hidden />{t('aiNewChat')}</button>}
      </div>
      {(about || file) && <p className="ai-ctx"><Sparkles size={16} aria-hidden />{t('aiSees')}: <bdi>{about || file?.name}</bdi></p>}
      <div className="ai-log" role="log" aria-live="polite" aria-relevant="additions">
        {empty && (
          <div className="ai-welcome">
            <h2>{t('aiWelcome')}</h2>
            <p className="muted">{t('aiWelcomeHint')}</p>
            <div className="ai-suggest">{suggestions.map((k) => <button key={k} type="button" className="btn small" onClick={() => void send(t(k))}>{t(k)}</button>)}</div>
          </div>
        )}
        {chat.messages.map((m, n) => m.role === 'user' ? (
          <article key={n} className="ai-msg is-user"><p dir="auto">{m.content}</p></article>
        ) : (
          <article key={n} className="ai-msg is-assistant">
            <Markdown text={m.content} />
            <footer className="ai-msg-foot">
              <small className="muted">{t('aiAnswerBy')}: {modelOf(m.model).name[i]}</small>
              <button type="button" className="icon-btn plain" aria-label={t('aiCopy')} onClick={() => void copy(m.content)}><Copy size={18} aria-hidden /></button>
              {n === lastAssistant && <button type="button" className="icon-btn plain" aria-label={t('aiRegenerate')} disabled={busy} onClick={regenerate}><RefreshCw size={18} aria-hidden /></button>}
            </footer>
          </article>
        ))}
        {busy && live && <article className="ai-msg is-assistant is-live"><Markdown text={live} /></article>}
        {busy && !live && <p className="muted ai-typing" role="status">{t('aiThinking')}</p>}
        {error && <p className="notice" role="alert">{error}</p>}
        <div ref={end} />
      </div>
      {switched && !busy && <p className="ai-switch" role="status"><strong>{modelOf(switched).name[i]}</strong> {t('aiSwitchedTail')}</p>}
      {file && <button type="button" className="btn small tonal ai-file" disabled={reading || pages !== null} onClick={() => void readFile()}><FileText size={18} aria-hidden />{pages ? t('aiFileOn') : reading ? t('aiFileReading') : t('aiReadFile')}</button>}
      {readFail && <p className="notice" role="alert">{t('aiFileFail')}</p>}
      <form className="ai-form" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <textarea rows={2} value={text} autoFocus={autoFocus} maxLength={1000} dir="auto" placeholder={t('aiPlaceholder')} aria-label={t('aiPlaceholder')}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); void send(text); } }} />
        {busy
          ? <button type="button" className="btn" onClick={() => abort.current?.abort()}><Square size={18} aria-hidden />{t('aiStop')}</button>
          : <button type="submit" className="btn primary" disabled={!text.trim()} aria-label={t('aiSend')}><Send size={18} aria-hidden /></button>}
      </form>
      <p className="ai-note muted">
        {left !== null && <><span>{t('aiBalance')}: <bdi>{left}</bdi> {t('aiPointsUnit')}</span> · </>}
        {t('aiNote')} {t(store.cloud ? 'aiPrivacyCloud' : 'aiPrivacyLocal')} {info.cost > 0 && <span>({t('aiCost')} <bdi>{info.cost}</bdi>)</span>}
      </p>
      {footer}
    </div>
  );
}

/** المحادثة داخل نافذة (محاضرة، سؤال اختبار…): تُحفظ في السجل كغيرها، وتعاد من الصفر بزر محادثة جديدة. */
function DialogChat({ close, ...props }: { close(): void; context?: string; about?: string; suggestions?: Key[]; file?: { name: string; url: string } }) {
  const { t } = usePrefs();
  const store = useAiChats();
  const [round, setRound] = useState(0);
  return <AskAiPanel key={round} store={store} {...props} autoFocus onNew={() => setRound((n) => n + 1)}
    footer={<Link to="/assistant" className="btn small" onClick={close}><History size={18} aria-hidden />{t('aiOpenHistory')}</Link>} />;
}

/** زر يفتح المساعد وهو يعرف ما في الصفحة. لا يظهر دون خادم (الوضع التجريبي) ولا إن أوقفته الإدارة. */
export default function AskAiButton({ context, suggestions, label, small = true, file, about }: { context?: string; suggestions?: Key[]; label?: string; small?: boolean; file?: { name: string; url: string }; about?: string }) {
  const { t } = usePrefs();
  const settings = useAiSettings();
  const [open, setOpen] = useState(false);
  if (!aiConfigured || !settings.enabled) return null;
  return (
    <>
      <button type="button" className={`btn tonal${small ? ' small' : ''}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><Sparkles size={18} aria-hidden />{label ?? t('aiAsk')}</button>
      {open && <Dialog title={t('aiAssistant')} onClose={() => setOpen(false)} className="ai-dialog"><DialogChat close={() => setOpen(false)} context={context} about={about ?? (context ?? '').split('\n')[0].slice(0, 80)} suggestions={suggestions} file={file} /></Dialog>}
    </>
  );
}
