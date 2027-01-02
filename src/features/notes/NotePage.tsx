import { NIcon, Eye, Image as ImageIcon, Pencil, Play, Sigma, Trash2, X, type IconProps } from '../../ui/brandIcons';
import ShareTextButton from '../chat/ShareTextButton';
import AskAiButton from '../ai/AskAi';
import { joinContext } from '../../lib/ai';
import { ViewLink } from '../viewer/ViewerProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useBackend, useCollection, useDoc, useSession, useStore } from '../../data/context';
import { aiConfigured } from '../../lib/ai';
import { upload, uploadsReady } from '../../lib/cloudinary';
import { useAiSettings } from '../ai/useAiSettings';
import { NOW, type Data } from '../../data/store';
import type { Item, Note } from '../../data/types';
import { parseTags } from '../../lib/tags';
import { useFeedback } from '../../ui/feedback';
import { BackLink, Empty, Field, Status, Select } from '../../ui/kit';
import NeedsRules from '../../ui/NeedsRules';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import RichText from './RichText';
import G3Head from '../cards/Head';
import { printNote } from '../cards/export';
import { usePins } from './pins';

const Bold = (p: IconProps) => <NIcon name="bold" {...p} />;
const Italic = (p: IconProps) => <NIcon name="italic" {...p} />;
const Underline = (p: IconProps) => <NIcon name="underline" {...p} />;
const Checks = (p: IconProps) => <NIcon name="clipboard-check" {...p} />;
const List = (p: IconProps) => <NIcon name="list" {...p} />;

interface Draft { title: string; body: string; subjectId: string; itemId: string; tags: string; images: string[]; at?: number }
type Saving = 'idle' | 'dirty' | 'saving' | 'saved' | 'local' | 'failed';
const content = (d: Draft) => ({ ...d, title: d.title.slice(0, 140), tags: parseTags(d.tags) });
const isBlank = (d: Draft) => !d.title.trim() && !d.body.trim() && !d.images.length;

/** محرر بحفظ تلقائي: بعد توقف الكتابة، وعند مغادرة الصفحة. */
function Editor({ id, initial, existing }: { id: string; initial: Draft; existing: boolean }) {
  const store = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useSession();
  const { t, lang } = usePrefs();
  const { run, confirm, toast } = useFeedback();
  const subjects = useSubjects();
  const pins = usePins();
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(existing && !!initial.body);
  const [status, setStatus] = useState<Saving>('idle');
  const items = useCollection<Item>(draft.subjectId ? 'items' : null, { where: ['subjectId', '==', draft.subjectId] });
  const latest = useRef(draft);
  latest.current = draft;
  const saved = useRef(JSON.stringify(content(initial)));
  const created = useRef(existing);
  const removed = useRef(false);
  const path = `users/${user.uid}/notes/${id}`;

  const flush = useCallback(() => {
    const data = content(latest.current);
    const snapshot = JSON.stringify(data);
    if (removed.current || snapshot === saved.current || (!created.current && isBlank(latest.current))) return false;
    saved.current = snapshot;
    const body: Data = { ...data, updatedAt: NOW };
    const write = created.current ? store.update(path, body) : store.set(path, { ...body, createdAt: NOW });
    created.current = true;
    setStatus(navigator.onLine ? 'saving' : 'local');
    write.then(
      () => { if (saved.current === snapshot) setStatus('saved'); },
      (error) => { console.error(error); saved.current = ''; setStatus('failed'); toast('noteNotSaved', true); },
    );
    return true;
  }, [store, path, toast]);

  useEffect(() => {
    if (JSON.stringify(content(draft)) === saved.current) return;
    setStatus('dirty');
    const timer = setTimeout(() => {
      // بعد أول حفظ لم تعد الملاحظة «جديدة»: إعادة التحميل تقرأ المحفوظ.
      if (flush() && location.state) navigate(location.pathname, { replace: true, state: null });
    }, 900);
    return () => clearTimeout(timer);
  }, [draft, flush, navigate, location.pathname, location.state]);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush); flush(); };
  }, [flush]);

  const set = (change: Partial<Draft>) => setDraft((old) => ({ ...old, ...change }));
  const label = { idle: '', dirty: t('noteEditing'), saving: t('noteSaving'), saved: t('eAutosaved'), local: t('noteLocal'), failed: t('noteNotSaved') }[status];
  const linked = items.data.find((i) => i.id === draft.itemId);
  const { demo } = useBackend();
  const aiSettings = useAiSettings();
  const aiOn = aiConfigured && aiSettings.enabled;
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  // أزرار الشريط تعدّل نص الملاحظة عند المؤشر وتعيد التحديد.
  const edit = (change: (text: string, a: number, b: number) => { text: string; a: number; b: number }) => {
    const el = area.current;
    if (!el) return;
    const r = change(el.value, el.selectionStart, el.selectionEnd);
    set({ body: r.text.slice(0, 20000) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.a, r.b); });
  };
  const wrap = (mark: string) => edit((v, a, b) => ({ text: v.slice(0, a) + mark + v.slice(a, b) + mark + v.slice(b), a: a + mark.length, b: b + mark.length }));
  const lines = (mark: string) => edit((v, a, b) => {
    const from = v.lastIndexOf('\n', a - 1) + 1;
    const to = v.indexOf('\n', b) < 0 ? v.length : v.indexOf('\n', b);
    const block = v.slice(from, to).split('\n').map((l) => mark + l).join('\n');
    return { text: v.slice(0, from) + block + v.slice(to), a: from, b: from + block.length };
  });
  const math = () => edit((v, a, b) => ({ text: v.slice(0, a) + '$$' + (v.slice(a, b) || 'x^2') + '$$' + v.slice(b), a: a + 2, b: a + 2 + (b - a || 3) }));
  const canUpload = !demo && uploadsReady && draft.images.length < 6;
  const tool = [
    { id: 'b', label: t('eBold'), Icon: Bold, run: () => wrap('**') }, { id: 'i', label: t('eItalic'), Icon: Italic, run: () => wrap('*') }, { id: 'u', label: t('eUnderline'), Icon: Underline, run: () => wrap('__') },
    { id: 'l', label: t('eBullets'), Icon: List, run: () => lines('• ') }, { id: 'c', label: t('eChecks'), Icon: Checks, run: () => lines('☐ ') }, { id: 'm', label: t('eMath'), Icon: Sigma, run: math },
  ];

  const tagTone = status === 'failed' ? 'red' : status === 'idle' || status === 'saved' ? 'green' : 'amber';
  const body = (
    <section className="card g3-editor">
      <label className="field"><span>{t('title')}</span><input aria-label={t('title')} placeholder={t('title')} dir="auto" maxLength={140} value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <div className="g3-tools" role="toolbar" aria-label={t('noteBody')}>
        {tool.map(({ id, label: l, Icon, run: act }) => <button key={id} type="button" className="btn small" disabled={preview} onMouseDown={(e) => e.preventDefault()} onClick={act}><Icon size={16} aria-hidden />{l}</button>)}
        <input ref={picker} type="file" accept="image/*" hidden onChange={async (e) => {
          const input = e.currentTarget; const file = input.files?.[0];
          if (!file) return;
          setSending(true);
          await run(async () => { const url = await upload(file, undefined, 'image'); setDraft((old) => ({ ...old, images: [...old.images, url].slice(0, 6) })); });
          setSending(false); input.value = '';
        }} />
        <button type="button" className="btn small" disabled={preview || !canUpload || sending} title={canUpload ? undefined : t('errUploadConfig')} onClick={() => picker.current?.click()}><ImageIcon size={16} aria-hidden />{t('eImageAdd')}</button>
        <span className="spacer" />
        <button type="button" className="btn small tonal" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? <Pencil size={16} aria-hidden /> : <Eye size={16} aria-hidden />}{t(preview ? 'editNote' : 'previewNote')}</button>
      </div>
      {preview ? (
        <article className="g3-sheet note-view">
          {draft.body ? <RichText text={draft.body} /> : <p className="muted">{t('emptyNote')}</p>}
          {draft.images.map((url, i) => <ViewLink key={url} url={url} name={`${t('noteImage')} ${i + 1}`}><img src={url} alt={`${t('noteImage')} ${i + 1}`} loading="lazy" /></ViewLink>)}
          {parseTags(draft.tags).length > 0 && <p className="chips">{parseTags(draft.tags).map((x) => <Link key={x} className="tag" to={`/notes?tag=${encodeURIComponent(x)}`}>{x}</Link>)}</p>}
        </article>
      ) : (
        <div className="g3-sheet is-edit">
          <textarea ref={area} aria-label={t('noteBody')} placeholder={t('noteBody')} dir="auto" maxLength={20000} value={draft.body} onChange={(e) => set({ body: e.target.value })} />
          <p className="muted g3-hint">{t('mathHint')} <bdi dir="ltr">$x^2$</bdi> {t('mathBlockHint')} <bdi dir="ltr">$$\int_0^1 x\,dx$$</bdi></p>
          {draft.images.length > 0 && <ul className="g3-thumbs">{draft.images.map((url, i) => (
            <li key={url}><img src={url} alt={`${t('noteImage')} ${i + 1}`} /><button type="button" className="icon-btn danger" aria-label={`${t('removeImage')} ${i + 1}`} onClick={() => set({ images: draft.images.filter((x) => x !== url) })}><X size={16} aria-hidden /></button></li>
          ))}</ul>}
          <Field label={t('tags')} hint={t('tagsHint')}><input maxLength={300} dir="auto" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} /></Field>
        </div>
      )}
    </section>
  );
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  return (
    <div className="g3-page">
      <G3Head title={draft.title || t('untitled')} sub={[subjects.nameOf(draft.subjectId), linked?.title].filter(Boolean).join(' · ')} crumb={[t('notes'), t(existing ? 'g3Edit' : 'newNote')]}>
        {label && <span className={`tag ${tagTone}`} role="status">{label}</span>}
        <button type="button" className="icon-btn danger" aria-label={t('delete')} onClick={async () => {
          if (!await confirm('confirmNote')) return;
          removed.current = true;
          if (!created.current || await run(() => store.remove(path), 'deleted')) navigate('/notes', { replace: true });
          else removed.current = false;
        }}><Trash2 size={18} aria-hidden /></button>
      </G3Head>
      <div className="g3-nt-layout">
        {body}
        <aside className="g3-nt-side">
          <section className="card">
            <div className="card-head"><h2>{t('g3NoteProps')}<NIcon name="notebook" size={18} className="ico" aria-hidden /></h2></div>
            <div className="form">
              <Field label={t('subject')}>
                <Select value={draft.subjectId} onChange={(e) => set({ subjectId: e.target.value, itemId: '' })}>
                  <option value="">{t('general')}</option>
                  {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
                </Select>
              </Field>
              {draft.subjectId && <Field label={t('relatedItem')}>
                <Select value={draft.itemId} onChange={(e) => set({ itemId: e.target.value })}>
                  <option value="">{t('none')}</option>
                  {items.data.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
                </Select>
              </Field>}
              {linked && <Link className="g3-lec" to={`/subjects/${linked.subjectId}/items/${linked.id}`}><Play size={16} aria-hidden /><span dir="auto">{linked.title}{draft.at !== undefined && <small> · {t('eAtMinute').replace('{t}', clock(draft.at))}</small>}</span></Link>}
              <label className="g3-switch"><span>{t('g3PinNote')}<small className="muted">{t('g3PinLocal')}</small></span><input type="checkbox" role="switch" checked={pins.isPinned(id)} onChange={(e) => pins.toggle(id, e.target.checked)} /></label>
            </div>
          </section>
          <section className="card">
            <div className="card-head"><h2>{t('g3ShareConvert')}<NIcon name="cards" size={18} className="ico" aria-hidden /></h2></div>
            <div className="g3-share">
              {aiOn && existing && draft.body.trim() && <AskAiButton primary small={false} label={t('eToCards')} suggestions={['eMakeCards']} about={draft.title} context={joinContext([`ملاحظة الطالب: ${draft.title}`, draft.body])} />}
              {existing && <ShareTextButton label={t('eShareClass')} text={`${draft.title}\n\n${draft.body}`} />}
            </div>
          </section>
        </aside>
      </div>
      <div className="g3-foot">
        {existing && <button type="button" className="btn" onClick={() => { if (!printNote(draft.title || t('untitled'), draft.body, parseTags(draft.tags), dir)) toast('errGeneric', true); }}><NIcon name="download" size={18} aria-hidden />{t('g3NotePdf')}</button>}
        {aiOn && <AskAiButton hint={t('g3AskWrite')} about={draft.title} context={joinContext([`ملاحظة الطالب: ${draft.title}`, draft.body])} suggestions={['aiExplain', 'aiExample']} />}
      </div>
    </div>
  );
}

const fromNote = (n: Note): Draft => ({ title: n.title, body: n.body, subjectId: n.subjectId, itemId: n.itemId, tags: n.tags.join('، '), images: n.images, ...(n.at !== undefined ? { at: n.at } : {}) });
const clock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`; };

function Loader({ id }: { id: string }) {
  const { user } = useSession();
  const { t } = usePrefs();
  const fresh = (useLocation().state as { fresh?: { subjectId: string; itemId: string } } | null)?.fresh;
  // الملاحظة الجديدة تبدأ فوراً حتى دون اتصال.
  const [start, setStart] = useState(() => (fresh ? { existing: false, draft: { title: '', body: '', tags: '', images: [], ...fresh } as Draft } : null));
  const note = useDoc<Note>(start ? null : `users/${user.uid}/notes/${id}`);
  useEffect(() => { if (note.data) setStart({ existing: true, draft: fromNote(note.data) }); }, [note.data]);
  if (start) return <Editor id={id} initial={start.draft} existing={start.existing} />;
  return <div className="g3-page"><BackLink to="/notes" />{note.loading || note.error ? <Status loading={note.loading} error={note.error} /> : !note.data && <Empty page title={t('notFound')} />}</div>;
}

export default function NotePage() {
  const { noteId = '' } = useParams();
  return <NeedsRules><Loader key={noteId} id={noteId} /></NeedsRules>;
}
