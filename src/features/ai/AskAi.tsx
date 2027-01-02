import { NIcon, ArrowDown, ChevronDown, Copy, FileText, History, Image as ImageIcon, Pencil, Plus, RefreshCw } from '../../ui/brandIcons';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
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
import NibrasIcon from '../../ui/NibrasIcon';
import AiMark from './AiMark';
import Composer, { MAX_QUESTION } from './Composer';
import Markdown from './Markdown';
import ModelPicker, { ModelSheet } from './ModelPicker';
import { forgetRun, runOf, runsVersion, startRun, subscribeRuns } from './runs';
import { useAiChats, type ChatStore } from './useAiChats';
import { useAiSettings } from './useAiSettings';
import { useKeyboardViewport } from './useKeyboardViewport';
import { usePlatformContext } from './usePlatformContext';

const SUGGESTIONS: Key[] = ['aiExplain', 'aiExample', 'aiSteps'];

/**
 * محادثة مع نبراس تُحفظ في السجل. context ما تراه الصفحة الآن (محاضرة، سؤال، ملاحظة…)؛ about عنوانه في السجل.
 * الجواب يستمر في الخلفية (runs.ts) فلا ينتظره القارئ: يصعد وينزل ويغادر المحادثة والصفحة ويجده محفوظاً.
 * تبديل الموديل في أي لحظة، حتى من فقاعة الجواب: الجديد يتسلم المحادثة كاملة ثم يجيب.
 */
export function AskAiPanel({ store, initial, about = '', context, suggestions = SUGGESTIONS, autoFocus, file, onNew, onChat, onBalance, titled, footer, lead, trail }: {
  store: ChatStore; initial?: AiChat | null; about?: string; context?: string; suggestions?: Key[]; autoFocus?: boolean;
  file?: { name: string; url: string }; onNew?(): void; onChat?(id: string): void; footer?: ReactNode;
  /** صفحة نبراس: رأس بالموديل الحالي، واقتراحات متابعة بعد كل جواب، ورصيد النقاط يصعد للصفحة */
  onBalance?(left: number): void; titled?: boolean; lead?: ReactNode; trail?: ReactNode;
}) {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const { auth } = useBackend();
  const settings = useAiSettings();
  const platform = usePlatformContext();
  useKeyboardViewport();
  const [chat, setChat] = useState<AiChat>(() => initial ?? blankChat(about, defaultModel));
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [left, setLeft] = useState<number | null>(null);
  const [switched, setSwitched] = useState('');
  const [editing, setEditing] = useState<{ at: number; text: string } | null>(null);
  const [regen, setRegen] = useState(false);
  const [picking, setPicking] = useState(false);
  // مرفقات السؤال القادم: الصور تذهب مع سؤال واحد، والملفات النصية وPDF تبقى مصدراً لكل أسئلة المحادثة.
  const [attached, setAttached] = useState<Attachment[]>([]);
  const [reading, setReading] = useState(0);
  // صور الأسئلة المرسلة (للعرض وللإعادة) بمفتاح وقت الرسالة؛ لا تُحفظ في السجل.
  const [shots, setShots] = useState<Record<number, string[]>>({});
  const announced = useRef(new Set<string>());
  const log = useRef<HTMLDivElement>(null);
  // التتبع: يلحق الجواب وهو يُكتب ما دام القارئ في الأسفل، وبمجرد صعوده يتركه يقرأ.
  const stick = useRef(true), touching = useRef(false), lastTop = useRef(0), lastHeight = useRef(0);
  const [away, setAway] = useState(false);
  // الجواب الجاري (قد يكون بدأ قبل أن تُفتح هذه الصفحة)
  useSyncExternalStore(subscribeRuns, () => runsVersion(chat.id));
  const run = runOf(chat.id);
  const busy = !!run && !run.done;
  const live = busy ? run!.partial : '';
  // نموذج حجبته الإدارة بعد حفظ المحادثة يُستبدل بأول مسموح.
  const model = settings.first(chat.model as AiModelKey);
  const info = modelOf(model), i = lang === 'en' ? 1 : 0;
  // لقراءة الصور نفضّل نبراس المتوازن (أدق في المسائل)، وإلا أول موديل يراها.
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
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    // نقصان الارتفاع (استبدال النص الجاري بالنهائي) ليس صعوداً من القارئ.
    if (el.scrollHeight >= lastHeight.current && el.scrollTop < lastTop.current - 2) stick.current = false;
    else if (gap < 24) stick.current = true;
    lastTop.current = el.scrollTop; lastHeight.current = el.scrollHeight;
    const far = gap > 120;
    setAway((was) => (was === far ? was : far));
  };
  useEffect(() => { if (stick.current && !touching.current) toBottom(); }, [chat.messages.length, busy, live]);
  // ظهور لوحة المفاتيح يقصّ السجل: نبقي آخر رسالة ظاهرة لمن كان عندها.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const keep = () => { if (stick.current) toBottom(); };
    vv.addEventListener('resize', keep);
    return () => vv.removeEventListener('resize', keep);
  }, []);
  useEffect(() => { onChat?.(chat.id); }, [chat.id, onChat]);
  // انتهى الجواب (ولو بعد مغادرة المحادثة ثم العودة): نأخذ نتيجته ونغلق السجل المؤقت.
  useEffect(() => {
    if (!run?.done) return;
    if (run.final) setChat(run.final);
    if (run.left !== undefined) { setLeft(run.left); onBalance?.(run.left); }
    if (run.error) setError(run.error instanceof AiError && run.error.code === 'disabled' && run.error.notice ? run.error.notice : t(aiMessage(run.error) as Key));
    forgetRun(chat.id);
  }, [run, run?.done, chat.id, t]);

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

  /** base = ما قبل السؤال؛ again = صور ومرفقات سؤال يعاد (تعديل أو إعادة)؛ forced = موديل مختار لهذه الإعادة. */
  const send = (question: string, base: AiMessage[] = chat.messages, again?: { images: string[]; files?: AiFile[] }, forced?: AiModelKey) => {
    const docs = attached.filter((a) => a.pages);
    const pics = again ? again.images : attached.filter((a) => a.image).map((a) => a.image!);
    const q = question.trim() || (pics.length || docs.length ? t('aiAboutAttach') : '');
    if (!q || busy || reading) return;
    // صورة مع موديل لا يقرؤها: ننتقل لأول موديل يقرؤها (الخادم يفعل ذلك أيضاً).
    let use = forced ?? model;
    if (pics.length && !sees(use)) {
      if (!seeing) { toast('aiNoVision', true); return; }
      use = seeing.key;
    }
    if (use !== model && chat.messages.length) setSwitched(use);
    const fresh = docs.filter((d) => !announced.current.has(d.id));
    const files: AiFile[] = again ? (again.files ?? []) : [...attached.filter((a) => a.image).map((a): AiFile => ({ name: a.name, kind: 'image' })), ...fresh.map((a): AiFile => ({ name: a.name, kind: a.kind as 'text' | 'pdf' }))];
    fresh.forEach((d) => announced.current.add(d.id));
    const asked: AiMessage = { role: 'user', content: q, at: Date.now(), ...(files.length ? { files } : {}) };
    // اسم أعاد المستخدم تسميته من السجل يبقى.
    const title = store.chats.find((c) => c.id === chat.id)?.title || chat.title || titleOf(q);
    const next: AiChat = { ...chat, title, model: use, messages: [...base, asked], updatedAt: asked.at };
    setChat(next); setError('');
    if (pics.length) setShots((all) => ({ ...all, [asked.at]: pics }));
    setText(''); if (!again) setAttached((all) => all.filter((a) => !a.image));
    stick.current = true;
    // السؤال يُحفظ فوراً، فيبقى في السجل لو غادر القارئ قبل الجواب.
    store.save(next).catch((e) => { console.error(e); toast('errGeneric', true); });
    // ترتيب السياق: الصفحة، فمقاطع الملف، فالمرفقات، فالمنصة؛ فإن قُصّ شيء كان من آخره.
    const share = Math.max(1500, Math.floor(4000 / Math.max(1, docs.length)));
    const full = joinContext([
      context, pages && `من ملف المحاضرة (${file?.name}):\n${pickPages(pages, q)}`,
      ...docs.map((d) => `من المرفق (${d.name}):\n${pickPages(d.pages!, q, share)}`),
      platform && `بيانات المنصة:\n${platform}`,
    ]);
    const history = base.map((m) => ({ role: m.role, content: m.files?.length ? `${m.content}\n[مرفقات: ${m.files.map((f) => f.name).join('، ')}]` : m.content }));
    startRun(next, async (signal, progress) => askAi(await auth.token(), { question: q, context: full, history, lang, model: use, ...(pics.length ? { images: pics } : {}) }, fetch, progress, signal), store.save, use);
  };

  const lastUser = chat.messages.map((m) => m.role).lastIndexOf('user');
  const regenerate = (forced?: AiModelKey) => {
    if (lastUser < 0) return;
    const m = chat.messages[lastUser];
    send(m.content, chat.messages.slice(0, lastUser), { images: shots[m.at] ?? [], files: m.files }, forced);
  };
  const saveEdit = () => {
    if (!editing) return;
    const at = chat.messages.findIndex((m) => m.at === editing.at);
    const q = editing.text.trim();
    if (at < 0 || !q) return;
    const m = chat.messages[at];
    setEditing(null);
    send(q, chat.messages.slice(0, at), { images: shots[m.at] ?? [], files: m.files });
  };
  const copy = async (content: string) => {
    try { await navigator.clipboard.writeText(content); toast('aiCopied'); } catch { toast('errGeneric', true); }
  };

  const lastAssistant = chat.messages.length && chat.messages[chat.messages.length - 1].role === 'assistant' ? chat.messages.length - 1 : -1;
  const empty = !chat.messages.length && !busy;
  // ملف مصدر سبق إرساله لا يكفي وحده لسؤال جديد.
  const canSend = (text.trim().length > 0 || attached.some((a) => a.image || !announced.current.has(a.id))) && !busy && reading === 0;
  return (
    <div className={titled ? 'ai-panel is-titled' : 'ai-panel'}>
      {titled && <header className="ai-head">
        {lead}
        <span className="ai-head-id"><AiMark size="m" /><span><strong dir="auto">{chat.title || t('aiName')}</strong><small>{t('g3AiSub')}</small></span></span>
        <span className="ai-head-model">
          <span className="ai-head-badge"><bdi>{info.name[i]}</bdi> · <bdi>{info.cost}</bdi> {t('aiPointsUnit')}</span>
          <button type="button" className="btn small" aria-haspopup="dialog" disabled={busy} onClick={() => setPicking(true)}>{t('eAiModel')}</button>
        </span>
        {trail}
      </header>}
      <div className="ai-bar">
        {(about || file) && <p className="ai-ctx" title={t('aiSees')}><NIcon name="book" size={16} aria-hidden /><bdi>{about || file?.name}</bdi></p>}
        {onNew && <button type="button" className="icon-btn plain ai-bar-new" aria-label={t('aiNewChat')} title={t('aiNewChat')} onClick={onNew}><Plus size={20} aria-hidden /></button>}
      </div>
      <div className="ai-log-wrap">
        <div ref={log} className="ai-log" role="log" aria-live="off" onScroll={onScroll}
          onTouchStart={() => { touching.current = true; }} onTouchMove={() => { stick.current = false; }} onTouchEnd={() => { touching.current = false; }} onTouchCancel={() => { touching.current = false; }}
          onWheel={(e) => { if (e.deltaY < 0) stick.current = false; }}>
          {empty && (
            <div className="ai-welcome">
              <AiMark size="l" />
              <h2 className="ai-brand">{t('aiName')}</h2>
              <p className="ai-hello">{t('aiWelcome')}</p>
              <p className="muted">{t('aiWelcomeHint')}</p>
              <div className="ai-suggest">{suggestions.map((k) => <button key={k} type="button" className="ai-suggestion" onClick={() => send(t(k))}>{t(k)}</button>)}</div>
            </div>
          )}
          {chat.messages.map((m, n) => m.role === 'user' ? (
            <div key={n} className={`ai-row is-user${editing?.at === m.at ? ' is-editing' : ''}`}>
              {editing?.at === m.at ? (
                <form className="ai-edit" onSubmit={(e) => { e.preventDefault(); saveEdit(); }}>
                  <p className="muted">{t('aiEditing')}</p>
                  <textarea autoFocus rows={3} dir="auto" maxLength={MAX_QUESTION} value={editing.text} aria-label={t('aiEdit')}
                    onChange={(e) => setEditing({ at: m.at, text: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }} />
                  <div className="ai-edit-actions">
                    <button type="button" className="btn small" onClick={() => setEditing(null)}>{t('cancel')}</button>
                    <button type="submit" className="btn small primary" disabled={!editing.text.trim()}>{t('aiEditSend')}</button>
                  </div>
                </form>
              ) : (
                <>
                  <span className="ai-who">{t('cYou')}</span>
                  <article className="ai-msg is-user">
                    {!!shots[m.at]?.length && <div className="ai-shots">{shots[m.at].map((src, k) => <img key={k} src={src} alt={m.files?.[k]?.name ?? ''} />)}</div>}
                    {m.files?.filter((f) => f.kind !== 'image' || !shots[m.at]?.length).map((f, k) => <span key={k} className="ai-chip is-sent">{f.kind === 'image' ? <ImageIcon size={14} aria-hidden /> : <FileText size={14} aria-hidden />}<span dir="auto">{f.name}</span></span>)}
                    <p dir="auto">{m.content}</p>
                  </article>
                  <div className="ai-actions">
                    <button type="button" className="icon-btn plain" aria-label={t('aiCopy')} title={t('aiCopy')} onClick={() => void copy(m.content)}><Copy size={17} aria-hidden /></button>
                    {!busy && <button type="button" className="icon-btn plain" aria-label={t('aiEdit')} title={t('aiEdit')} onClick={() => setEditing({ at: m.at, text: m.content })}><Pencil size={17} aria-hidden /></button>}
                  </div>
                </>
              )}
            </div>
          ) : (
            <article key={n} className="ai-msg is-assistant">
              <span className="ai-who"><AiMark size="s" />{t('aiName')}</span>
              <Markdown text={m.content} />
              <footer className="ai-msg-foot">
                {n === lastAssistant && !busy
                  ? <button type="button" className="ai-by" aria-haspopup="dialog" title={t('aiRegenWith')} aria-label={`${t('aiRegenWith')}: ${modelOf(m.model).name[i]}`} onClick={() => setRegen(true)}><AiMark size="s" />{modelOf(m.model).name[i]}<ChevronDown size={14} aria-hidden /></button>
                  : <span className="ai-by is-static"><AiMark size="s" />{modelOf(m.model).name[i]}</span>}
                <span className="ai-actions">
                  <button type="button" className="icon-btn plain" aria-label={t('aiCopy')} title={t('aiCopy')} onClick={() => void copy(m.content)}><Copy size={17} aria-hidden /></button>
                  {n === lastAssistant && <button type="button" className="icon-btn plain" aria-label={t('aiRegenerate')} title={t('aiRegenerate')} disabled={busy} onClick={() => regenerate()}><RefreshCw size={17} aria-hidden /></button>}
                </span>
              </footer>
            </article>
          ))}
          {titled && lastAssistant >= 0 && !busy && <div className="ai-follow" role="group" aria-label={t('aiAsk')}>
            {(['eFollowExample', 'eFollowQuiz', 'eFollowCards'] as const).map((k) => <button key={k} type="button" onClick={() => send(t(({ eFollowExample: 'eFollowExampleAsk', eFollowQuiz: 'eFollowQuizAsk', eFollowCards: 'eFollowCardsAsk' } as const)[k]))}>{t(k)}</button>)}
          </div>}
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
        <Composer model={<ModelPicker value={model} onChange={pick} models={settings.models} disabled={busy} />} text={text} setText={setText} attachments={attached} onFiles={(f) => void addFiles(f)} onRemove={drop} busy={busy} canSend={canSend}
          onSend={() => send(text)} onStop={() => run?.controller.abort()} autoFocus={autoFocus && matchMedia('(hover: hover)').matches} />
        <p className="ai-note muted">
          {left !== null && <><span>{t('aiBalance')}: <bdi>{left}</bdi> {t('aiPointsUnit')}</span> · </>}
          {t('aiNote')} {t(store.cloud ? 'aiPrivacyCloud' : 'aiPrivacyLocal')} {info.cost > 0 && <span>({t('aiCost')} <bdi>{info.cost}</bdi>)</span>}
        </p>
        {footer}
      </div>
      {picking && <ModelSheet title={t('aiModelPick')} value={model} models={settings.models} onClose={() => setPicking(false)} onPick={(k) => { setPicking(false); pick(k); }} />}
      {regen && <ModelSheet title={t('aiRegenTitle')} hint={t('aiRegenWith')} value={model} models={settings.models} onClose={() => setRegen(false)} onPick={(k) => { setRegen(false); regenerate(k); }} />}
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
export default function AskAiButton({ context, suggestions, label, small = true, file, about, iconOnly, hint, primary }: { context?: string; suggestions?: Key[]; label?: string; small?: boolean; file?: { name: string; url: string }; about?: string; iconOnly?: boolean; hint?: string; primary?: boolean }) {
  const { t, lang } = usePrefs();
  const settings = useAiSettings();
  const [open, setOpen] = useState(false);
  if (!aiConfigured || !settings.enabled) return null;
  return (
    <>
      {hint
        ? <button type="button" className="g3-ask" aria-haspopup="dialog" onClick={() => setOpen(true)}><NibrasIcon size={22} /><strong>{label ?? t('aiAsk')}</strong><small>{hint}</small><NIcon name={lang === 'ar' ? 'arrow-left' : 'arrow-right'} size={16} aria-hidden /></button>
        : iconOnly
        ? <button type="button" className="icon-btn plain" aria-haspopup="dialog" aria-label={label ?? t('aiAsk')} title={label ?? t('aiAsk')} onClick={() => setOpen(true)}><NibrasIcon size={22} /></button>
        : <button type="button" className={`btn ${primary ? 'primary' : 'tonal'}${small ? ' small' : ''}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><NibrasIcon size={18} />{label ?? t('aiAsk')}</button>}
      {open && <Dialog title={t('aiAssistant')} onClose={() => setOpen(false)} className="ai-dialog"><DialogChat close={() => setOpen(false)} context={context} about={about ?? (context ?? '').split('\n')[0].slice(0, 80)} suggestions={suggestions} file={file} /></Dialog>}
    </>
  );
}
