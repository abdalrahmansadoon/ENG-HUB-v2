import { Check, ChevronDown, FileImage, FileText, NIcon, Trash2, Upload } from '../../ui/brandIcons';
import { useRef, useState } from 'react';
import { useBackend, useCollection, useSession } from '../../data/context';
import type { Submission, Task, TaskResponse } from '../../data/types';
import { limitsMB, upload, uploadsReady } from '../../lib/cloudinary';
import { memberOptions } from '../../lib/tasks';
import { safeUrl } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Field, Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useTaskActions } from './actions';
import { SubmissionView } from './Submissions';

/** تسليمات العضو نفسه لمهمة تتطلب مراجعة: آخر نسخة ثم نموذج التسليم في مكانه. */
export default function SubmissionBox({ task, mine, disabled }: { task: Task; mine?: TaskResponse; disabled: boolean }) {
  const { user, rules2 } = useSession();
  const { t } = usePrefs();
  const all = useCollection<Submission>(rules2 && mine?.version ? `tasks/${task.id}/responses/${user.uid}/submissions` : null);
  const [open, setOpen] = useState(false);
  const [latest, ...older] = [...all.data].sort((a, b) => b.version - a.version);
  const can = memberOptions(task, mine).submit && rules2;
  const handed = Boolean(mine?.version);
  // التسليم الأول يظهر نموذجه مباشرة، وإعادة التسليم تُفتح بزر.
  const form = can && (!handed || open);

  return (
    <section className="card g1-solution no-print">
      <header className="card-head">
        <h2><NIcon name="upload" size={20} className="ico" aria-hidden />{t('g1HandIn')}</h2>
        <span className={handed ? 'tag green' : 'tag gray'}>{t(handed ? 'bHandedState' : 'bNotHandedYet')}</span>
      </header>
      <Status loading={all.loading} error={all.error} />
      {latest && <div className="g1-last"><SubmissionView submission={latest} /></div>}
      {older.length > 0 && <details className="group">
        <summary><span>{t('earlierVersions')} (<bdi>{older.length}</bdi>)</span><ChevronDown size={20} aria-hidden /></summary>
        <div className="g1-last">{older.map((s) => <SubmissionView key={s.id} submission={s} />)}</div>
      </details>}
      {can && handed && !open && <button className="btn primary" disabled={disabled} onClick={() => setOpen(true)}><Upload size={18} aria-hidden />{t('resubmit')}</button>}
      {!can && handed && task.noResubmit && mine?.status !== 'done' && <p className="muted">{t('noResubmit')}</p>}
      {form && <SubmitForm task={task} mine={mine} disabled={disabled} onDone={() => setOpen(false)} />}
    </section>
  );
}

/** منطقة سحب وإفلات للملفات: ترفع كل ملف إلى Cloudinary وتعيد رابطه. */
function DropZone({ count, onUploaded, onBusy }: { count: number; onUploaded(url: string, name: string): void; onBusy(busy: boolean): void }) {
  const { demo } = useBackend();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  if (demo || !uploadsReady) return <p className="muted">{t('errUploadConfig')}</p>;
  const take = async (files: FileList | null) => {
    for (const file of Array.from(files ?? []).slice(0, Math.max(0, 6 - count))) {
      setPercent(0); onBusy(true);
      await run(async () => onUploaded(await upload(file, setPercent), file.name));
      setPercent(null); onBusy(false);
    }
  };
  return (
    <div className={over ? 'g1-drop is-over' : 'g1-drop'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}>
      <button type="button" className="g1-drop-btn" disabled={percent !== null || count >= 6} onClick={() => input.current?.click()} aria-label={t('g1PickFile')}>
        <span>{percent === null ? t('g1PickFile') : `${t('uploading')} ${percent}%`}</span><Upload size={18} aria-hidden />
      </button>
      <small>{t('bDropPick').replace('{n}', String(limitsMB.image))}</small>
      <input ref={input} type="file" multiple hidden accept="image/*,application/pdf" onChange={(e) => { void take(e.currentTarget.files); e.currentTarget.value = ''; }} />
      {percent !== null && <progress max={100} value={percent} />}
    </div>
  );
}

function SubmitForm({ task, mine, disabled, onDone }: { task: Task; mine?: TaskResponse; disabled: boolean; onDone(): void }) {
  const { t } = usePrefs();
  const { run, toast } = useFeedback();
  const { submit } = useTaskActions();
  // المسودة تبقى على الجهاز حتى يتم التسليم.
  const key = `enghub.draft.task:${task.id}`;
  const [draft, setDraft] = useState(() => {
    const empty = { text: '', link: '', urls: [] as string[], names: [] as string[] };
    try { return { ...empty, ...JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<typeof empty> }; } catch { return empty; }
  });
  const keep = (value: typeof draft) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* التخزين غير متاح */ } return value; };
  const change = (next: Partial<typeof draft>) => setDraft((old) => keep({ ...old, ...next }));
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const link = draft.link.trim() ? safeUrl(draft.link) : '';
    if (draft.link.trim() && !link) { toast('errUrl', true); return; }
    const text = draft.text.trim();
    if (!text && !link && !draft.urls.length) { toast('emptySolution', true); return; }
    setBusy(true);
    if (await run(() => submit(task, mine, { text, link, urls: draft.urls, names: draft.names }), 'handedIn')) {
      try { localStorage.removeItem(key); } catch { /* التخزين غير متاح */ }
      setDraft({ text: '', link: '', urls: [], names: [] });
      onDone();
    }
    setBusy(false);
  };

  return (
    <form className="g1-submit" onSubmit={(e) => { e.preventDefault(); if (!busy && !uploading && !disabled) void save(); }}>
      {task.noResubmit && <p className="notice">{t('oneSubmit')}</p>}
      <DropZone count={draft.urls.length} onBusy={setUploading}
        onUploaded={(url, name) => setDraft((old) => keep({ ...old, urls: [...old.urls, url], names: [...old.names, name.slice(0, 120)] }))} />
      {draft.urls.length > 0 && <ul className="g1-files is-up">{draft.urls.map((url, i) => (
        <li key={url}>
          <span className="tile">{/\.pdf($|\?)/i.test(url) ? <FileText size={20} aria-hidden /> : <FileImage size={20} aria-hidden />}</span>
          <b><bdi>{draft.names[i]}</bdi></b>
          <button type="button" className="icon-btn plain danger" aria-label={`${t('removeLink')}: ${draft.names[i]}`}
            onClick={() => change({ urls: draft.urls.filter((_, n) => n !== i), names: draft.names.filter((_, n) => n !== i) })}><Trash2 size={16} aria-hidden /></button>
        </li>
      ))}</ul>}
      <Field label={t('bNoteForAdmin')} hint={t('optional')}><textarea rows={4} maxLength={5000} dir="auto" placeholder={t('bNotePlaceholder')} value={draft.text} onChange={(e) => change({ text: e.target.value })} /></Field>
      <Field label={t('solutionLink')} hint={t('optional')}><input type="url" dir="ltr" maxLength={500} value={draft.link} onChange={(e) => change({ link: e.target.value })} /></Field>
      <div className="g1-submit-foot">
        <button className="btn primary" disabled={busy || uploading || disabled} aria-busy={busy}>{t(mine?.version ? 'resubmit' : 'bSubmitSolution')}<Check size={18} aria-hidden /></button>
        <small>{t('bEditBeforeReview')}</small>
      </div>
    </form>
  );
}
