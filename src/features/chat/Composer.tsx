import { Check, FileText, ImagePlus, Paperclip, Pencil, Reply, SendHorizontal, Smile, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { upload, uploadsReady } from '../../lib/cloudinary';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';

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
  onCancelReply(): void; onCancelEdit(): void;
  /** يرفض الوعد إن فشل الإرسال، فنعيد النص */
  onSend(draft: Draft): Promise<unknown>;
  onSaveEdit(text: string): void;
}

export default function Composer({ draftKey, reply, editing, canAttach, onCancelReply, onCancelEdit, onSend, onSaveEdit }: Props) {
  const { t } = usePrefs();
  const { run } = useFeedback();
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

  const pick = async (input: HTMLInputElement, kind: 'image' | 'file') => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPanel(null); setProgress(0);
    await run(async () => {
      const url = await upload(file, setProgress, kind === 'image' ? 'image' : undefined);
      setAttachment(kind === 'image' ? { imageUrl: url } : { fileUrl: url, fileName: file.name.slice(0, 140) });
    });
    setProgress(null);
    area.current?.focus();
  };

  const insert = (emoji: string) => {
    const el = area.current!;
    const from = el.selectionStart ?? text.length;
    const to = el.selectionEnd ?? from;
    setText((text.slice(0, from) + emoji + text.slice(to)).slice(0, 2000));
    requestAnimationFrame(() => el.setSelectionRange(from + emoji.length, from + emoji.length));
  };

  return (
    <form className="c-composer" onSubmit={send}
      onKeyDown={(e) => { if (e.key !== 'Escape') return; if (panel) setPanel(null); else if (editing) onCancelEdit(); else if (reply) onCancelReply(); else return; e.preventDefault(); e.stopPropagation(); area.current?.focus(); }}>
      {(editing || reply) && <div className="c-context">
        {editing ? <Pencil size={18} aria-hidden /> : <Reply size={18} className="flip" aria-hidden />}
        <p><strong>{editing ? t('cEditing') : <>{t('cReplyingTo')} <bdi>{reply!.name}</bdi></>}</strong><span><bdi>{editing ? editing.text : reply!.text}</bdi></span></p>
        <button type="button" className="icon-btn plain" aria-label={t('cancel')} onClick={editing ? onCancelEdit : onCancelReply}><X size={18} /></button>
      </div>}
      {progress !== null && <p className="c-context" role="status">{t('uploading')} <bdi>{progress}%</bdi></p>}
      {!editing && hasAttachment && <div className="c-context">
        {attachment.imageUrl ? <img src={attachment.imageUrl} alt={t('image')} /> : <><FileText size={22} aria-hidden /><p><span><bdi>{attachment.fileName}</bdi></span></p></>}
        <button type="button" className="icon-btn plain c-end" aria-label={t('cRemoveAttach')} onClick={() => setAttachment({})}><X size={18} /></button>
      </div>}
      {panel === 'emoji' && <div className="c-emoji" role="group" aria-label={t('cEmoji')}>{EMOJI.map((e) => <button key={e} type="button" onClick={() => insert(e)}>{e}</button>)}</div>}
      {panel === 'attach' && <div className="c-attach">
        <label><span className="c-attach-icon"><ImagePlus size={20} aria-hidden /></span>{t('cAttachImage')}<input type="file" accept="image/*" onChange={(e) => pick(e.currentTarget, 'image')} /></label>
        <label><span className="c-attach-icon"><FileText size={20} aria-hidden /></span>{t('cAttachFile')}<input type="file" onChange={(e) => pick(e.currentTarget, 'file')} /></label>
      </div>}
      <div className="c-row-input">
        <div className="c-field">
          <button type="button" className="icon-btn plain" aria-label={t('cEmoji')} aria-expanded={panel === 'emoji'} onClick={() => setPanel(panel === 'emoji' ? null : 'emoji')}><Smile size={22} aria-hidden /></button>
          <textarea ref={area} rows={1} maxLength={2000} dir="auto" aria-label={t('writeMessage')} placeholder={t('writeMessage')} value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } }} />
          {canAttach && uploadsReady && !editing && <button type="button" className="icon-btn plain" aria-label={t('cAttach')} aria-expanded={panel === 'attach'} disabled={progress !== null}
            onClick={() => setPanel(panel === 'attach' ? null : 'attach')}><Paperclip size={21} aria-hidden /></button>}
        </div>
        <button className="c-send" aria-label={t(editing ? 'cSaveEdit' : 'send')} disabled={!ready}>
          {editing ? <Check size={22} aria-hidden /> : <SendHorizontal size={21} className="flip" aria-hidden />}
        </button>
      </div>
    </form>
  );
}
