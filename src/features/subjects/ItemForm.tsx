import { ArrowUp, Plus, Trash2 } from '../../ui/brandIcons';
import { useState } from 'react';
import { useDoc, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW } from '../../data/store';
import type { Attachment, Item, ItemCategory, Subject, VideoPart } from '../../data/types';
import { partsOf } from '../../lib/lectures';
import { chaptersText, parseChapters } from '../../lib/chapters';
import { safeUrl } from '../../lib/video';
import { REQUIRED_DEFAULT } from '../../lib/watch';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Field, Form, Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import UploadField from '../../ui/UploadField';
import { categories } from './terms';

const newPart = (): VideoPart => ({ id: Math.random().toString(36).slice(2, 10), title: '', url: '' });
const MAX_PARTS = 20;
const MAX_FILES = 10;

export default function ItemForm({ item, subjectId, category: initial, onClose }: { item?: Item; subjectId: string; category: ItemCategory; onClose(): void }) {
  const store = useStore();
  const log = useLog();
  const { t } = usePrefs();
  const { run, toast } = useFeedback();
  const subject = useDoc<Subject>(`subjects/${subjectId}`);
  const [title, setTitle] = useState(item?.title ?? '');
  // الجزء الأول معرفه main دائماً، فيبقى سجل المشاهدة عند تقسيم المحاضرة.
  const [parts, setParts] = useState<VideoPart[]>(() => (item ? partsOf(item) : [{ id: 'main', title: '', url: '' }]));
  const [group, setGroup] = useState(item?.group ?? '');
  const [category, setCategory] = useState<ItemCategory>(item?.category ?? initial);
  const [lecturerId, setLecturer] = useState(item?.lecturerId ?? '');
  const [number, setNumber] = useState(item?.number ? String(item.number) : '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [chapters, setChapters] = useState(() => chaptersText(item?.chapters));
  const [files, setFiles] = useState<Attachment[]>(item?.files ?? []);
  const [fileName, setFileName] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [required, setRequired] = useState(String(item?.required ?? REQUIRED_DEFAULT));
  const [uploads, setUploads] = useState(0);
  const busy = (b: boolean) => setUploads((n) => n + (b ? 1 : -1));
  const lecture = category === 'lectures';
  const many = lecture && parts.length > 1;
  const patch = (id: string, change: Partial<VideoPart>) => setParts((all) => all.map((p) => (p.id === id ? { ...p, ...change } : p)));

  const addFile = () => {
    const url = safeUrl(fileUrl);
    if (!url) { toast('errUrl', true); return; }
    setFiles((all) => [...all, { name: (fileName.trim() || new URL(url).hostname).slice(0, 140), url }].slice(0, MAX_FILES));
    setFileName(''); setFileUrl('');
  };

  const save = async () => {
    const used = lecture ? parts : parts.slice(0, 1);
    const clean = used.map((p) => {
      const captions = p.captions ? safeUrl(p.captions) : '';
      return { id: p.id, title: p.title.trim(), url: safeUrl(p.url), ...(captions ? { captions } : {}) };
    });
    // رابط مرفق كُتب ولم يُضغط «إضافة» يُضاف أيضاً.
    const pending = fileUrl.trim() ? safeUrl(fileUrl) : '';
    if (clean.some((p) => !p.url) || (fileUrl.trim() && !pending)) { toast('errUrl', true); return; }
    const all = pending ? [...files, { name: (fileName.trim() || new URL(pending).hostname).slice(0, 140), url: pending }] : files;
    // رابط واحد دون عنوان أو ترجمة لا يحتاج قائمة أجزاء.
    const simple = clean.length === 1 && !clean[0].title && !('captions' in clean[0]) && clean[0].id === 'main';
    const data = {
      title: title.trim(), url: clean[0].url, group: group.trim(), category, subjectId,
      parts: simple ? [] : clean, description: description.trim(), chapters: parseChapters(chapters), files: all.slice(0, MAX_FILES),
      lecturerId: lecture ? lecturerId : '', number: lecture && Number(number) > 0 ? Math.round(Number(number)) : null,
      required: Math.min(100, Math.max(10, Math.round(Number(required) || REQUIRED_DEFAULT))),
    };
    if (!(await run(() => (item ? store.update(`items/${item.id}`, data) : store.add('items', { ...data, createdAt: NOW })), 'saved'))) return;
    log('item.save', title.trim());
    onClose();
  };

  const partFields = (p: VideoPart, i: number) => (
    <>
      {many && <Field label={t('partTitle')} hint={t('optional')}><input maxLength={140} value={p.title} onChange={(e) => patch(p.id, { title: e.target.value })} /></Field>}
      <Field label={t('link')}><input required type="url" dir="ltr" placeholder="https://" value={p.url} onChange={(e) => patch(p.id, { url: e.target.value })} /></Field>
      <UploadField label={t('orUpload')} onBusy={busy} onUploaded={(u, n) => { patch(p.id, { url: u }); if (i === 0) setTitle((old) => old || n.slice(0, 140)); }} />
      {lecture && <details>
        <summary>{t('captions')}{p.captions ? ' ✓' : ''}</summary>
        <Field label={t('captionsLink')} hint={t('optional')}><input type="url" dir="ltr" placeholder="https://…/captions.vtt" value={p.captions ?? ''} onChange={(e) => patch(p.id, { captions: e.target.value })} /></Field>
        <UploadField label={t('orUpload')} accept=".vtt" only="raw" onBusy={busy} onUploaded={(u) => patch(p.id, { captions: u })} />
      </details>}
    </>
  );

  return (
    <Dialog title={t(item ? 'editItem' : 'addItem')} onClose={onClose}>
      <Form onSubmit={save} submitLabel={t('save')} disabled={uploads > 0}>
        <Field label={t('title')}><input required maxLength={140} pattern=".*\S.*" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="two">
          <Field label={t('section')}><Select value={category} onChange={(e) => setCategory(e.target.value as ItemCategory)}>{categories.map((c) => <option key={c} value={c}>{t(c)}</option>)}</Select></Field>
          <Field label={t('group')} hint={t('optional')}><input maxLength={80} value={group} onChange={(e) => setGroup(e.target.value)} /></Field>
        </div>
        {lecture && <div className="two">
          {!!subject.data?.lecturers?.length && <Field label={t('lecturer')} hint={t('optional')}><Select value={lecturerId} onChange={(e) => setLecturer(e.target.value)}><option value="">{t('none')}</option>{subject.data.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>}
          <Field label={t('lectureNo')} hint={t('optional')}><input type="number" min={1} max={999} inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value)} /></Field>
        </div>}
        {!many ? partFields(parts[0], 0) : parts.map((p, i) => (
          <fieldset key={p.id} className="part-edit">
            <legend>{t('part')} {i + 1}</legend>
            {partFields(p, i)}
            <div className="actions">
              {i > 0 && <button type="button" className="text-btn" onClick={() => setParts((all) => { const next = [...all]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; return next; })}><ArrowUp size={16} aria-hidden />{t('moveUp')}</button>}
              <button type="button" className="text-btn danger" onClick={() => setParts((all) => all.filter((x) => x.id !== p.id))}><Trash2 size={16} aria-hidden />{t('removePart')}</button>
            </div>
          </fieldset>
        ))}
        {lecture && parts.length < MAX_PARTS && <button type="button" className="btn dashed" onClick={() => setParts([...parts, newPart()])}><Plus size={16} aria-hidden />{t('addPart')}</button>}
        {lecture && <Field label={t('chapters')} hint={t('chaptersHint')}><textarea rows={4} dir="auto" maxLength={4000} value={chapters} placeholder={'0:00 مقدمة\n12:30 قاعدة لوبيتال'} onChange={(e) => setChapters(e.target.value)} /></Field>}
        <Field label={t('description')} hint={t('optional')}><textarea rows={3} maxLength={4000} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        <fieldset>
          <legend>{t('attachments')}</legend>
          {files.map((f, i) => (
            <div key={`${f.url}${i}`} className="link-row"><bdi>{f.name}</bdi><button type="button" className="icon-btn plain" aria-label={`${t('delete')}: ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Trash2 size={16} aria-hidden /></button></div>
          ))}
          {files.length < MAX_FILES && <>
            <Field label={t('fileName')} hint={t('optional')}><input maxLength={140} value={fileName} onChange={(e) => setFileName(e.target.value)} /></Field>
            <Field label={t('fileLink')}><input type="url" dir="ltr" placeholder="https://" value={fileUrl} onChange={(e) => setFileUrl(e.target.value)} /></Field>
            <UploadField label={t('orUpload')} onBusy={busy} onUploaded={(u, n) => setFiles((all) => [...all, { name: n.slice(0, 140), url: u }].slice(0, MAX_FILES))} />
            <button type="button" className="text-btn" disabled={!fileUrl.trim()} onClick={addFile}><Plus size={16} aria-hidden />{t('addAttachment')}</button>
          </>}
        </fieldset>
        {lecture && <Field label={t('requiredWatch')} hint="%"><input type="number" min={10} max={100} inputMode="numeric" value={required} onChange={(e) => setRequired(e.target.value)} /></Field>}
      </Form>
    </Dialog>
  );
}
