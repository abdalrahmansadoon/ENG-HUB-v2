import { ArrowUp, File as FileIcon, Image as ImageIcon, Mic, Paperclip, Square, X } from '../../ui/brandIcons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ACCEPT, type Attachment } from '../../lib/attach';
import { dictationSupported, startDictation, type Dictation } from '../../lib/dictation';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';

export const MAX_QUESTION = 1000;

/**
 * مربع كتابة المساعد: حقل يكبر بكتابتك، ومرفقات (صورة أو ملف)، وإملاء صوتي، وزر إرسال يتحول إلى إيقاف أثناء الجواب.
 * على الهاتف Enter سطر جديد والإرسال بالزر؛ على الحاسوب Enter يرسل وShift+Enter سطر جديد.
 */
export default function Composer({ text, setText, attachments, onFiles, onRemove, busy, canSend, onSend, onStop, autoFocus, model }: {
  text: string; setText(v: string): void; attachments: Attachment[]; onFiles(files: File[]): void; onRemove(id: string): void;
  busy: boolean; canSend: boolean; onSend(): void; onStop(): void; autoFocus?: boolean; model?: ReactNode;
}) {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const dictation = useRef<Dictation | null>(null);
  const [listening, setListening] = useState(false);
  const mic = dictationSupported();
  const live = useRef(text);
  live.current = text;

  // ارتفاع الحقل يتبع النص حتى ست أسطر تقريباً ثم يتمرر.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [text]);
  useEffect(() => () => dictation.current?.stop(), []);
  useEffect(() => { if (busy) dictation.current?.stop(); }, [busy]);

  const toggleMic = () => {
    if (dictation.current) { dictation.current.stop(); return; }
    // الإملاء يُلحق بما كُتب، لا يستبدله
    const cur = live.current;
    const base = cur && !/\s$/.test(cur) ? `${cur} ` : cur;
    const session = startDictation(lang, (said, interim) => setText(`${base}${said}${interim}`.slice(0, MAX_QUESTION)), (error) => {
      dictation.current = null; setListening(false);
      if (error === 'not-allowed' || error === 'service-not-allowed') toast('aiMicDenied', true);
      else if (error) toast('aiMicFail', true);
    });
    if (!session) { toast('aiMicFail', true); return; }
    dictation.current = session; setListening(true);
  };

  const near = text.length > MAX_QUESTION * 0.85;
  return (
    <form className="ai-composer" onSubmit={(e) => { e.preventDefault(); if (canSend) onSend(); }}>
      {attachments.length > 0 && (
        <ul className="ai-chips" aria-label={t('aiAttach')}>
          {attachments.map((a) => (
            <li key={a.id} className="ai-chip" title={a.kind === 'image' ? undefined : t('aiSourceHint')}>
              {a.kind === 'image' && a.image ? <img src={a.image} alt="" /> : a.kind === 'image' ? <ImageIcon size={16} aria-hidden /> : <FileIcon size={16} aria-hidden />}
              <span dir="auto">{a.name}</span>
              <button type="button" className="ai-chip-x" aria-label={`${t('aiRemove')}: ${a.name}`} onClick={() => onRemove(a.id)}><X size={14} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      <textarea ref={box} rows={1} value={text} autoFocus={autoFocus} maxLength={MAX_QUESTION} dir="auto" enterKeyHint="enter"
        placeholder={listening ? t('aiListening') : t('aiPlaceholder')} aria-label={t('aiPlaceholder')}
        onChange={(e) => { if (dictation.current) dictation.current.stop(); setText(e.target.value); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) { e.preventDefault(); if (canSend) onSend(); } }} />
      <div className="ai-tools" onMouseDown={(e) => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }}>
        <input ref={picker} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <button type="button" className="ai-tool" aria-label={t('aiAttach')} title={t('aiAttach')} disabled={busy} onClick={() => picker.current?.click()}><Paperclip size={20} aria-hidden /></button>
        {model}
        <span className="ai-tools-gap" />
        {near && <small className="ai-count muted"><bdi>{text.length}/{MAX_QUESTION}</bdi></small>}
        {mic && <button type="button" className={`ai-tool${listening ? ' is-on' : ''}`} aria-pressed={listening} aria-label={t(listening ? 'aiMicStop' : 'aiMic')} title={t(listening ? 'aiMicStop' : 'aiMic')} disabled={busy} onClick={toggleMic}><Mic size={20} aria-hidden /></button>}
        {busy
          ? <button type="button" className="ai-send is-stop" aria-label={t('aiStop')} title={t('aiStop')} onClick={onStop}><Square size={16} fill="currentColor" aria-hidden /></button>
          : <button type="submit" className="ai-send" aria-label={t('aiSend')} title={t('aiSend')} disabled={!canSend}><ArrowUp size={20} className="ai-send-ico" aria-hidden /><span className="ai-send-txt">{t('send')}</span></button>}
      </div>
    </form>
  );
}
