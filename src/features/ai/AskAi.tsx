import { FileText, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBackend } from '../../data/context';
import { aiConfigured, aiMessage, askAi, joinContext, type Turn } from '../../lib/ai';
import { pickPages } from '../../lib/aiContext';
import { readPdf } from '../../lib/pdfText';
import type { Key } from '../../lib/i18n';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import RichText from '../notes/RichText';
import { usePlatformContext } from './usePlatformContext';

const SUGGESTIONS: Key[] = ['aiExplain', 'aiExample', 'aiSteps'];

/** محادثة قصيرة مع المساعد؛ context ما تراه الصفحة الآن (محاضرة، سؤال، ملاحظة…) ويصل المساعد معه. */
export function AskAiPanel({ context, suggestions = SUGGESTIONS, autoFocus, file }: { context?: string; suggestions?: Key[]; autoFocus?: boolean; file?: { name: string; url: string } }) {
  const { t, lang } = usePrefs();
  const { auth } = useBackend();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [live, setLive] = useState('');
  const platform = usePlatformContext();
  // ملف المحاضرة: يُقرأ عند الطلب فقط (تنزيل الملف)، ثم تُختار منه الصفحات الأقرب لكل سؤال.
  const [pages, setPages] = useState<string[] | null>(null);
  const [reading, setReading] = useState(false);
  const [readFail, setReadFail] = useState(false);
  const readFile = async () => {
    if (!file || reading) return;
    setReading(true); setReadFail(false);
    try { const all = await readPdf(file.url); if (all.some((x) => x.length > 20)) setPages(all); else setReadFail(true); } catch { setReadFail(true); } finally { setReading(false); }
  };
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }); }, [turns, busy, live]);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    const history = turns;
    setTurns([...history, { role: 'user', content: q }]);
    setText(''); setError(''); setBusy(true); setLive('');
    try {
      // ترتيب السياق: الصفحة، فمقاطع الملف، فالمنصة؛ فإن قُصّ شيء كان من آخره.
      const full = joinContext([context, pages && `من ملف المحاضرة (${file?.name}):\n${pickPages(pages, q)}`, platform && `بيانات المنصة:\n${platform}`]);
      const r = await askAi(await auth.token(), { question: q, context: full, history, lang }, fetch, setLive);
      setTurns((all) => [...all, { role: 'assistant', content: r.answer }]);
      setLeft(r.left);
    } catch (e) { setError(aiMessage(e)); } finally { setBusy(false); setLive(''); }
  };

  return (
    <div className="ai-panel">
      <div className="ai-log" role="log" aria-live="polite" aria-label={t('aiAssistant')}>
        {!turns.length && <p className="muted">{t('aiEmpty')}</p>}
        {turns.map((m, i) => <div key={i} className={`ai-msg is-${m.role}`}>{m.role === 'user' ? <p dir="auto">{m.content}</p> : <RichText text={m.content} />}</div>)}
        {busy && live && <div className="ai-msg is-assistant"><RichText text={live} /></div>}
        {busy && !live && <p className="muted" role="status">{t('aiThinking')}</p>}
        {error && <p className="notice" role="alert">{t(error as Key)}</p>}
        <div ref={end} />
      </div>
      {file && <button type="button" className="btn small tonal ai-file" disabled={reading || pages !== null} onClick={() => void readFile()}><FileText size={18} aria-hidden />{pages ? t('aiFileOn') : reading ? t('aiFileReading') : t('aiReadFile')}</button>}
      {readFail && <p className="notice" role="alert">{t('aiFileFail')}</p>}
      {!turns.length && <div className="ai-suggest">{suggestions.map((k) => <button key={k} type="button" className="btn small tonal" disabled={busy} onClick={() => void send(t(k))}>{t(k)}</button>)}</div>}
      <form className="ai-form" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <textarea rows={2} value={text} maxLength={1000} dir="auto" autoFocus={autoFocus} placeholder={t('aiPlaceholder')} aria-label={t('aiPlaceholder')} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />
        <button type="submit" className="btn primary" disabled={busy || !text.trim()} aria-label={t('aiSend')}><Send size={18} aria-hidden /></button>
      </form>
      <p className="muted ai-note">{t('aiNote')}{left !== null && <> · {t('aiLeft')} <bdi>{left}</bdi></>}</p>
    </div>
  );
}

/** زر يفتح المساعد وهو يعرف ما في الصفحة. لا يظهر دون خادم (الوضع التجريبي). */
export default function AskAiButton({ context, suggestions, label, small = true, file }: { context?: string; suggestions?: Key[]; label?: string; small?: boolean; file?: { name: string; url: string } }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  if (!aiConfigured) return null;
  return (
    <>
      <button type="button" className={`btn tonal${small ? ' small' : ''}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><Sparkles size={18} aria-hidden />{label ?? t('aiAsk')}</button>
      {open && <Dialog title={t('aiAssistant')} onClose={() => setOpen(false)} className="ai-dialog"><AskAiPanel context={context} suggestions={suggestions} file={file} autoFocus /></Dialog>}
    </>
  );
}
