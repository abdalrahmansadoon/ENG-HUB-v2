import { ArrowDown, Copy, FileText, History, Image as ImageIcon, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBackend } from '../../data/context';
import { aiConfigured, aiMessage, AiError, askAi, joinContext } from '../../lib/ai';
import { blankChat, titleOf, type AiChat, type AiFile, type AiMessage } from '../../lib/aiChats';
import { pickPages } from '../../lib/aiContext';
import { defaultModel, modelOf, sees, type AiModelKey } from '../../lib/aiModels';
import { AttachError, kindOf, MAX_ATTACH, MAX_IMAGES, readAttachment, type Attachment } from '../../lib/attach';
import { readPdf } from '../../lib/pdfText';
import type { Key } from '../../lib/i18n';
import { useFeedback } from '../../ui/feedback';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import Composer from './Composer';
import Markdown from './Markdown';
import ModelPicker from './ModelPicker';
import { useAiChats, type ChatStore } from './useAiChats';
import { useAiSettings } from './useAiSettings';
import { useKeyboardViewport } from './useKeyboardViewport';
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
  useKeyboardViewport();
  const [chat, setChat] = useState<AiChat>(() => initial ?? blankChat(about, defaultModel));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [live, setLive] = useState('');
  const [switched, setSwitched] = useState('');
  // مرفقات السؤال القادم: الصور تذهب مع سؤال واحد، والملفات النصية وPDF تبقى مصدراً لكل أسئلة المحادثة.
  const [attached, setAttached] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(0);
  // صور الأسئلة المرسلة (للعرض وللإعادة) بمفتاح وقت الرسالة؛ لا تُحفظ في السجل.
  const [shots, setShots] = useState<Record<number, string[]>>({});
  const announced = useRef(new Set<string>());
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const [away, setAway] = useState(false);
  // نموذج حجبته الإدارة بعد حفظ المحادثة يُستبدل بأول مسموح.
  const model = settings.first(chat.model as AiModelKey);
  const info = modelOf(model), i = lang === 'en' ? 1 : 0;
  // لقراءة الصور نفضّل المتوازن (أدق في المسائل)، وإلا أول موديل يراها.
  const seeing = settings.models.find((m) => m.key === 'balanced' && 'vision' in m) ?? settings.models.find((m) => 'vision' in m);

  // ملف المحاضرة: يُقرأ عند الطلب فقط (تنزيل الملف)، ثم تُختار منه الصفحات الأقرب لكل سؤال.
  const [pages, setPages] = useState<string[] | null>(null);
  const [lectureReading, setLectureReading] = useState(false);
  const [readFail, setReadFail] = useState(false);
  const readFile = async () => {
    if (!file || lectureReading) return;
    setLectureReading(true); setReadFail(false);
    try { const all = await readPdf(file.url); if (all.some((x) => x.length > 20)) setPages(all); else setReadFail(true); } catch { setReadFail(true); } finally { setLectureReading(false); }
  };

  const toBottom = (smooth = false) => { const el = log.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); };
  const onScroll = () => {
    const el = log.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stick.current = near;
    setAway((was) => (was === !near ? was : !near));
  };
  // يتبع آخر رسالة إن كان القارئ عندها؛ ومن صعد يقرأ لا يُسحب إلى الأسفل.
  useEffect(() => { if (stick.current) toBottom(); }, [chat.messages.length, busy, live]);
  // ظهور لوحة المفاتيح يقصّ السجل: نبقي آخر رسالة ظاهرة.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const keep = () => { if (stick.current) toBottom(); };
    vv.addEventListener('resize', keep);
    return () => vv.removeEventListener('resize', keep);
  }, []);
  useEffect(() => { onChat?.(chat.id); }, [chat.id, onChat]);
  useEffect(() => () => abort.current?.abort(), []);

  const pick = (key: AiModelKey) => {
    if (key === model) return;
    setChat((c) => ({ ...c, model: key }));
    if (chat.messages.length) setSwitched(key);
  };

  const addFiles = async (picked: File[]) => {
    if (!picked.length) return;
    let images = attached.filter((a) => a.kind === 'image').length, total = attached.length;
    for (const f of picked) {
      const kind = kindOf(f);
      if (total >= MAX_ATTACH || (kind === 'image' && images >= MAX_IMAGES)) { toast('aiAttachMax', true); break; }
      if (kind === 'image' && !seeing) { toast('aiNoVision', true); continue; }
      setReading((n) => n + 1);
      try {
        const a = await readAttachment(f);
        setAttached((all) => [...all, a]);
        total++; if (a.kind === 'image') images++;
      } catch (e) { toast(e instanceof AttachError ? e.key : 'aiAttachFail', true); } finally { setReading((n) => n - 1); }
    }
  };
  const drop = (id: string) => setAttached((all) => all.filter((a) => a.id !== id));

  /** base = ما قبل السؤال (للإعادة)؛ الافتراضي كل رسائل المحادثة. again = صور ومرفقات سؤال يعاد. */
  const send = async (question: string, base: AiMessage[] = chat.messages, again?: { images: string[]; files?: AiFile[] }) => {
    const docs = attached.filter((a) => a.pages);
    const pics = again ? again.images : attached.filter((a) => a.image).map((a) => a.image!);
    const q = question.trim() || (pics.length || docs.length ? t('aiAboutAttach') : '');
    if (!q || busy || reading) return;
    // صورة مع موديل لا يقرؤها: ننتقل لأول موديل يقرؤها (الخادم يفعل ذلك أيضاً).
    let use = model;
    if (pics.length && !sees(model)) {
      if (!seeing) { toast('aiNoVision', true); return; }
      use = seeing.key; setSwitched(use);
    }
    const fresh = docs.filter((d) => !announced.current.has(d.id));
    const files: AiFile[] = again?.files ?? [...attached.filter((a) => a.image).map((a): AiFile => ({ name: a.name, kind: 'image' })), ...fresh.map((a): AiFile => ({ name: a.name, kind: a.kind as 'text' | 'pdf' }))];
    fresh.forEach((d) => announced.current.add(d.id));
    const asked: AiMessage = { role: 'user', content: q, at: Date.now(), ...(files.length ? { files } : {}) };
    const title = chat.title || titleOf(q);
    setChat((c) => ({ ...c, title, model: use, messages: [...base, asked] }));
    if (pics.length) setShots((all) => ({ ...all, [asked.at]: pics }));
    setText(''); setError(''); setBusy(true); setLive(''); if (!again) setAttached((all) => all.filter((a) => !a.image)); stick.current = true;
    const controller = new AbortController();
    abort.current = controller;
    let partial = '';
    const finish = (content: string, by: string) => {
      const answered: AiMessage = { role: 'assistant', content, model: by, at: Date.now() };
      const next: AiChat = { ...chat, title, model: use, messages: [...base, asked, answered], updatedAt: answered.at };
      setChat(next);
      store.save(next).catch((e) => { console.error(e); toast('errGeneric', true); });
    };
    try {
      // ترتيب السياق: الصفحة، فمقاطع الملف، فالمرفقات، فالمنصة؛ فإن قُصّ شيء كان من آخره.
      const share = Math.max(1500, Math.floor(4000 / Math.max(1, docs.length)));
      const full = joinContext([
        context, pages && `من ملف المحاضرة (${file?.name}):\n${pickPages(pages, q)}`,
        ...docs.map((d) => `من المرفق (${d.name}):\n${pickPages(d.pages!, q, share)}`),
        platform && `بيانات المنصة:\n${platform}`,
      ]);
      const history = base.map((m) => ({ role: m.role, content: m.files?.length ? `${m.content}\n[مرفقات: ${m.files.map((f) => f.name).join('، ')}]` : m.content }));
      const r = await askAi(await auth.token(), { question: q, context: full, history, lang, model: use, ...(pics.length ? { images: pics } : {}) }, fetch, (x) => { partial = x; setLive(x); }, controller.signal);
      finish(r.answer, r.model || use);
      setLeft(r.left);
    } catch (e) {
      if (controller.signal.aborted) { if (partial.trim()) finish(`${partial.trim()} …`, use); }
      else setError(e instanceof AiError && e.code === 'disabled' && e.notice ? e.notice : t(aiMessage(e) as Key));
    } finally { setBusy(false); setLive(''); abort.current = null; }
  };

  const regenerate = () => {
    const at = chat.messages.map((m) => m.role).lastIndexOf('user');
    if (at < 0) return;
    const m = chat.messages[at];
    void send(m.content, chat.messages.slice(0, at), shots[m.at] || m.files?.length ? { images: shots[m.at] ?? [], files: m.files } : undefined);
  };
  const copy = async (content: string) => {
    try { await navigator.clipboard.writeText(content); toast('aiCopied'); } catch { toast('errGeneric', true); }
  };

  const lastAssistant = chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant' ? chat.messages.length - 1 : -1;
  const empty = !chat.messages.length && !busy;
  // ملف مصدر سبق إرساله لا يكفي وحده لسؤال جديد.
  const canSend = (text.trim().length > 0 || attached.some((a) => a.image || !announced.current.has(a.id))) && !busy && reading === 0;
  return (
    <div className="ai-panel">
      <div className="ai-bar">
        <ModelPicker value={model} onChange={pick} models={settings.models} disabled={busy} />
        {(about || file) && <p className="ai-ctx" title={t('aiSees')}><Sparkles size={14} aria-hidden /><bdi>{about || file?.name}</bdi></p>}
        {onNew && <button type="button" className="icon-btn plain ai-bar-new" aria-label={t('aiNewChat')} title={t('aiNewChat')} onClick={onNew}><Plus size={20} aria-hidden /></button>}
      </div>
      <div className="ai-log-wrap">
        <div ref={log} className="ai-log" role="log" aria-live="polite" aria-relevant="additions" onScroll={onScroll}>
          {empty && (
            <div className="ai-welcome">
              <span className="ai-welcome-mark" aria-hidden><Sparkles size={26} /></span>
              <h2>{t('aiWelcome')}</h2>
              <p className="muted">{t('aiWelcomeHint')}</p>
              <div className="ai-suggest">{suggestions.map((k) => <button key={k} type="button" className="ai-suggestion" onClick={() => void send(t(k))}>{t(k)}</button>)}</div>
            </div>
          )}
          {chat.messages.map((m, n) => m.role === 'user' ? (
            <article key={n} className="ai-msg is-user">
              {!!shots[m.at]?.length && <div className="ai-shots">{shots[m.at].map((src, k) => <img key={k} src={src} alt={m.files?.[k]?.name ?? ''} />)}</div>}
              {m.files?.filter((f) => f.kind !== 'image' || !shots[m.at]?.length).map((f, k) => <span key={k} className="ai-chip is-sent">{f.kind === 'image' ? <ImageIcon size={14} aria-hidden /> : <FileText size={14} aria-hidden />}<span dir="auto">{f.name}</span></span>)}
              <p dir="auto">{m.content}</p>
            </article>
          ) : (
            <article key={n} className="ai-msg is-assistant">
              <Markdown text={m.content} />
              <footer className="ai-msg-foot">
                <small className="muted">{modelOf(m.model).name[i]}</small>
                <button type="button" className="icon-btn plain" aria-label={t('aiCopy')} title={t('aiCopy')} onClick={() => void copy(m.content)}><Copy size={18} aria-hidden /></button>
                {n === lastAssistant && <button type="button" className="icon-btn plain" aria-label={t('aiRegenerate')} title={t('aiRegenerate')} disabled={busy} onClick={regenerate}><RefreshCw size={18} aria-hidden /></button>}
              </footer>
            </article>
          ))}
          {busy && live && <article className="ai-msg is-assistant is-live"><Markdown text={live} /></article>}
          {busy && !live && <p className="ai-typing" role="status"><span className="ai-dots" aria-hidden><i /><i /><i /></span>{t('aiThinking')}</p>}
          {error && <p className="notice" role="alert">{error}</p>}
        </div>
        {away && <button type="button" className="ai-jump" aria-label={t('aiJump')} title={t('aiJump')} onClick={() => { stick.current = true; toBottom(true); }}><ArrowDown size={18} aria-hidden /></button>}
      </div>
      <div className="ai-dock">
        {switched && !busy && <p className="ai-switch" role="status"><strong>{modelOf(switched).name[i]}</strong> {t('aiSwitchedTail')}</p>}
        {file && <button type="button" className="ai-lecture" disabled={lectureReading || pages !== null} onClick={() => void readFile()}><FileText size={16} aria-hidden />{pages ? t('aiFileOn') : lectureReading ? t('aiFileReading') : t('aiReadFile')}</button>}
        {readFail && <p className="notice" role="alert">{t('aiFileFail')}</p>}
        <Composer text={text} setText={setText} attachments={attached} onFiles={(f) => void addFiles(f)} onRemove={drop} busy={busy} canSend={canSend}
          onSend={() => void send(text)} onStop={() => abort.current?.abort()} autoFocus={autoFocus && matchMedia('(hover: hover)').matches} />
        <p className="ai-note muted">
          {left !== null && <><span>{t('aiBalance')}: <bdi>{left}</bdi> {t('aiPointsUnit')}</span> · </>}
          {t('aiNote')} {t(store.cloud ? 'aiPrivacyCloud' : 'aiPrivacyLocal')} {info.cost > 0 && <span>({t('aiCost')} <bdi>{info.cost}</bdi>)</span>}
        </p>
        {footer}
      </div>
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
