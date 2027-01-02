import { NIcon, Check, FileText, ImagePlus, Mic, Pencil, Reply, SendHorizontal, Smile, Trash2, X } from '../../ui/brandIcons';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { mentionOf } from '../../lib/chat';
import { normalize } from '../../lib/search';
import { upload, uploadsReady } from '../../lib/cloudinary';
import { useFeedback } from '../../ui/feedback';
import { clock } from '../../lib/voice';
import { usePrefs } from '../../ui/prefs';
import { useRecorder } from './useRecorder';

export interface Draft { text: string; imageUrl?: string; fileUrl?: string; fileName?: string }
const EMOJI = '😀 😁 😂 🤣 😊 😍 🥰 😘 😎 🤓 🤔 🫡 😴 😅 😬 🙄 😮 😢 😭 😤 😡 🤯 🥳 🤝 👍 👎 👏 🙌 🙏 💪 ✌️ 👌 👀 🧠 ❤️ 💚 💛 💔 🔥 ✨ 🎉 💯 ✅ ❌ ❓ ❗ ⏰ 📌 📎 📚 📖 📝 ✏️ 📐 📏 🧮 🔬 🧪 💻 📊 🎓 ☕ 🌙'.split(' ');

const readDraft = (key: string) => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
export const writeDraft = (key: string, value: string) => {
  try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* التخزين غير متاح */ }
};

interface Props {
  draftKey: string;
  reply: { name: string; text: string } | null;
  editing: { id: string; text: string; media: boolean } | null;
  canAttach: boolean;
  people?: { id: string; name: string }[];
  onCancelReply(): void; onCancelEdit(): void;
  /** يرفض الوعد إن فشل الإرسال، فنعيد النص */
  onSend(draft: Draft): Promise<unknown>;
  onSaveEdit(text: string): void;
}

export default function Composer({ draftKey, reply, editing, canAttach, people = [], onCancelReply, onCancelEdit, onSend, onSaveEdit }: Props) {
  const { t, lang } = usePrefs();
  const { run, toast } = useFeedback();
  const voice = useRecorder();
  const [draft, setDraft] = useState(() => readDraft(draftKey));
  const [edited, setEdited] = useState('');
  const [attachment, setAttachment] = useState<Omit<Draft, 'text'>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [panel, setPanel] = useState<'emoji' | 'attach' | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const text = editing ? edited : draft;
  const setText = editing ? setEdited : setDraft;
  useEffect(() => { writeDraft(draftKey, draft); }, [draftKey, draft]);
  useEffect(() => { if (editing) { setEdited(editing.text); setPanel(null); area.current?.focus(); } }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const replying = reply ? `${reply.name} ${reply.text}` : '';
  useEffect(() => { if (replying) area.current?.focus(); }, [replying]);
  // ارتفاع الحقل يتبع النص.
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  // اقتراح الأعضاء عند كتابة @ قبل المؤشر.
  const [caret, setCaret] = useState(0);
  const typed = /(?:^|\s)@([\p{L}\p{N}]*)$/u.exec(text.slice(0, caret));
  const wanted = typed ? normalize(typed[1]) : null;
  const suggestions = wanted === null || editing ? [] : people.filter((p) => normalize(p.name).includes(wanted)).slice(0, 5);
  const mention = (name: string) => {
    if (!typed) return;
    const start = caret - typed[1].length - 1;
    const word = `@${mentionOf(name)} `;
    setText((text.slice(0, start) + word + text.slice(caret)).slice(0, 2000));
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(start + word.length, start + word.length); setCaret(start + word.length); });
  };

  const hasAttachment = !!(attachment.imageUrl || attachment.fileUrl);
  const ready = editing ? (!!text.trim() || editing.media) && progress === null : (!!text.trim() || hasAttachment) && progress === null;

  const send = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready) return;
    const value = text.trim();
    setPanel(null);
    if (editing) { onSaveEdit(value); return; }
    const sent: Draft = { text: value, ...attachment };
    setDraft(''); setAttachment({});
    onSend(sent).catch(() => {
      // لا نمحو ما كتبه بعدها.
      setDraft((now) => now || sent.text);
      setAttachment({ imageUrl: sent.imageUrl, fileUrl: sent.fileUrl, fileName: sent.fileName });
    });
    area.current?.focus();
  };

  const pick = (input: HTMLInputElement, kind: 'image' | 'file') => {
    const file = input.files?.[0];
    input.value = '';
    return take(file, kind);
  };
  const attachable = canAttach && uploadsReady && !editing && progress === null;
  const [dragging, setDragging] = useState(false);
  // لصق صورة من الحافظة أو سحب ملف إلى الصندوق: نفس مسار الإرفاق.
  const fromTransfer = (data: DataTransfer | null) => {
    const file = data?.files?.[0];
    if (!file || !attachable) return false;
    void take(file, file.type.startsWith('image/') ? 'image' : 'file');
    return true;
  };
  const take = async (file: File | undefined, kind: 'image' | 'file') => {
    if (!file) return;
    setPanel(null); setProgress(0);
    await run(async () => {
      const url = await upload(file, setProgress, kind === 'image' ? 'image' : undefined);
      setAttachment(kind === 'image' ? { imageUrl: url } : { fileUrl: url, fileName: file.name.slice(0, 140) });
    });
    setProgress(null);
    area.current?.focus();
  };

  // الإرسال مباشرة بعد التسجيل: رفع الملف ثم رسالة بلا نص. الملف الأقصر من ثانية يُهمل.
  const sendVoice = async () => {
    const file = await voice.stop();
    if (!file) { toast('cVoiceShort', true); return; }
    setProgress(0);
    await run(async () => { const url = await upload(file, setProgress, 'video'); await onSend({ text: '', fileUrl: url, fileName: file.name }); });
    setProgress(null);
  };
  const canVoice = canAttach && uploadsReady && voice.supported && !editing && !ready && progress === null;
  const startVoice = async () => { setPanel(null); if (!(await voice.start(() => void sendVoice()))) toast('cVoiceDenied', true); };

  const insert = (emoji: string) => {
    const el = area.current!;
    const from = el.selectionStart ?? text.length;
    const to = el.selectionEnd ?? from;
    setText((text.slice(0, from) + emoji + text.slice(to)).slice(0, 2000));
    requestAnimationFrame(() => el.setSelectionRange(from + emoji.length, from + emoji.length));
  };

  return (
    <form className={dragging ? 'g3-c-composer is-drop' : 'g3-c-composer'} onSubmit={send}
      onDragOver={(e) => { if (attachable && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
      onDrop={(e) => { setDragging(false); if (fromTransfer(e.dataTransfer)) e.preventDefault(); }}
      onKeyDown={(e) => { if (e.key !== 'Escape') return; if (panel) setPanel(null); else if (editing) onCancelEdit(); else if (reply) onCancelReply(); else return; e.preventDefault(); e.stopPropagation(); area.current?.focus(); }}>
      {(editing || reply) && <div className="g3-c-context">
        {editing ? <Pencil size={18} aria-hidden /> : <Reply size={18} className="flip" aria-hidden />}
        <p><strong>{editing ? t('cEditing') : <>{t('cReplyingTo')} <bdi>{reply!.name}</bdi></>}</strong><span><bdi>{editing ? editing.text : reply!.text}</bdi></span></p>
        <button type="button" className="icon-btn plain" aria-label={t('cancel')} onClick={editing ? onCancelEdit : onCancelReply}><X size={18} /></button>
      </div>}
      {progress !== null && <p className="g3-c-context" role="status">{t('uploading')} <bdi>{progress}%</bdi></p>}
      {!editing && hasAttachment && <div className="g3-c-context">
        {attachment.imageUrl ? <img src={attachment.imageUrl} alt={t('image')} /> : <><FileText size={22} aria-hidden /><p><span><bdi>{attachment.fileName}</bdi></span></p></>}
        <button type="button" className="icon-btn plain g3-c-end" aria-label={t('cRemoveAttach')} onClick={() => setAttachment({})}><X size={18} /></button>
      </div>}
      {suggestions.length > 0 && <ul className="g3-c-mentions" role="listbox" aria-label={t('cMention')}>{suggestions.map((p) => <li key={p.id} role="option" aria-selected={false}><button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => mention(p.name)}><bdi>{p.name}</bdi></button></li>)}</ul>}
      {panel === 'emoji' && <div className="g3-c-emoji" role="group" aria-label={t('cEmoji')}>{EMOJI.map((e) => <button key={e} type="button" onClick={() => insert(e)}>{e}</button>)}</div>}
      {panel === 'attach' && <div className="g3-c-attach">
        <label><span className="g3-c-attach-icon"><ImagePlus size={20} aria-hidden /></span>{t('cAttachImage')}<input type="file" accept="image/*" onChange={(e) => pick(e.currentTarget, 'image')} /></label>
        <label><span className="g3-c-attach-icon"><FileText size={20} aria-hidden /></span>{t('cAttachFile')}<input type="file" onChange={(e) => pick(e.currentTarget, 'file')} /></label>
      </div>}
      {voice.seconds !== null ? (
        <div className="g3-c-row-input g3-c-voice" role="group" aria-label={t('cVoiceRecording')}>
          <button type="button" className="icon-btn plain danger" aria-label={t('cVoiceCancel')} onClick={voice.cancel}><Trash2 size={21} aria-hidden /></button>
          <p className="g3-c-voice-time" role="timer"><span className="g3-c-rec-dot" aria-hidden /> {t('cVoiceRecording')} <bdi>{clock(voice.seconds)}</bdi></p>
          <button type="button" className="g3-c-send" aria-label={t('cVoiceSend')} onClick={() => void sendVoice()}><SendHorizontal size={21} className="flip" aria-hidden /></button>
        </div>
      ) : <div className="g3-c-row-input">
        <div className="g3-c-field">
          {canAttach && uploadsReady && !editing && <button type="button" className="icon-btn plain g3-c-attach-btn" aria-label={t('cAttach')} aria-expanded={panel === 'attach'} disabled={progress !== null}
            onClick={() => setPanel(panel === 'attach' ? null : 'attach')}><NIcon name="file-plus" size={21} aria-hidden /></button>}
          <textarea ref={area} rows={1} maxLength={2000} dir="auto" aria-label={t('writeMessage')} placeholder={t('writeMessage')} value={text}
            onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart ?? 0); }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onPaste={(e) => { if (fromTransfer(e.clipboardData)) e.preventDefault(); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }} />
          <button type="button" className="icon-btn plain g3-c-emoji-btn" aria-label={t('cEmoji')} aria-expanded={panel === 'emoji'} onClick={() => setPanel(panel === 'emoji' ? null : 'emoji')}><Smile size={22} aria-hidden /></button>
        </div>
        {canVoice && <button type="button" className="g3-c-mic" aria-label={t('cVoice')} onClick={() => void startVoice()}><Mic size={22} aria-hidden /></button>}
        <button className="g3-c-send" aria-label={t(editing ? 'cSaveEdit' : 'send')} disabled={!ready}>
          {editing ? <Check size={22} aria-hidden /> : <NIcon name={lang === 'ar' ? 'arrow-left' : 'arrow-right'} size={20} className="g3-c-send-ico" aria-hidden />}<span className="g3-c-send-txt">{t(editing ? 'cSaveEdit' : 'send')}</span>
        </button>
      </div>}
    </form>
  );
}
