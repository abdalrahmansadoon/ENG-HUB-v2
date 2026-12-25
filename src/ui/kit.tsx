import { ArrowLeft, ArrowRight, Check, ChevronDown, X } from './brandIcons';
import { Children, isValidElement, useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { usePrefs } from './prefs';

export function Dialog({ title, onClose, children, className }: { title: string; onClose(): void; children: ReactNode; className?: string }) {
  const { t } = usePrefs();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => { el.close(); opener?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} className={className} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header className="dialog-head">
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-btn plain" onClick={onClose} aria-label={t('close')}><X size={20} /></button>
      </header>
      {children}
    </dialog>
  );
}

/** نموذج يمنع الإرسال المزدوج. */
export function Form({ onSubmit, submitLabel, children, disabled }: { onSubmit(): Promise<unknown>; submitLabel: string; children: ReactNode; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || disabled) return;
    setBusy(true);
    try { await onSubmit(); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="form">
      {children}
      <button className="btn primary" disabled={busy || disabled} aria-busy={busy}>{submitLabel}</button>
    </form>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}{hint && <small> ({hint})</small>}</span>{children}</label>;
}

export function Meter({ value, total, label }: { value: number; total: number; label: string }) {
  const { t } = usePrefs();
  const ratio = total ? Math.min(value / total, 1) : 0;
  return (
    <div className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
      <div className="meter-track"><i style={{ width: `${ratio * 100}%` }} /></div>
      <span className="meter-value"><bdi>{value}</bdi> {t('of')} <bdi>{total}</bdi></span>
    </div>
  );
}

/** صورة العضو، أو أول حرف من اسمه. */
export function Avatar({ name, url, size, tone }: { name: string; url?: string; size?: 'small' | 'large'; tone?: number }) {
  return (
    <span className={`avatar ${size ?? ''} ${tone ? `tone-${tone}` : ''}`} aria-hidden="true">
      {url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : [...name.trim()][0] ?? '?'}
    </span>
  );
}

/** `page` حين تكون الحالة هي محتوى الصفحة كله، فيصبح العنوان عنوان الصفحة. */
export function Empty({ title, page, children }: { title: string; page?: boolean; children?: ReactNode }) {
  return <div className="empty">{page ? <h1>{title}</h1> : <p>{title}</p>}{children}</div>;
}

export function Status({ loading, error }: { loading?: boolean; error?: Error | null }) {
  const { t } = usePrefs();
  if (error) return <Empty title={t('errLoad')}><button className="btn" onClick={() => location.reload()}>{t('retry')}</button></Empty>;
  if (loading) return <div className="loading" role="status"><span className="sr">{t('loading')}</span><i /><i /><i /></div>;
  return null;
}

/** شاشة الانتظار قبل ظهور هيكل التطبيق. */
export function Splash() {
  const { t } = usePrefs();
  return <div className="splash" role="status"><img src="./icon.svg" alt="" width="72" height="72" /><span className="sr">{t('loading')}</span></div>;
}

export function BackLink({ to }: { to: string }) {
  const { t, lang } = usePrefs();
  const Icon = lang === 'ar' ? ArrowRight : ArrowLeft;
  return <Link to={to} className="back" aria-label={t('back')}><Icon size={20} aria-hidden /></Link>;
}

/** ترويسة الصفحة: فتات الخبز «مساحة الطالب / …» ثم العنوان والعنوان الفرعي؛ children هي أدوات الصفحة (أزرار) في الطرف المقابل. */
export function PageHead({ title, sub, crumb, children }: { title: string; sub?: string; crumb?: string | string[]; children?: ReactNode }) {
  const { t } = usePrefs();
  const trail = [t('g0Workspace'), ...(crumb === undefined ? [title] : Array.isArray(crumb) ? crumb : [crumb])];
  // توافقاً مع الاستعمال القديم: عنصر <p> بين الأبناء هو العنوان الفرعي، وغيره أدوات.
  const kids = Children.toArray(children);
  const subEl = kids.find((c) => isValidElement(c) && c.type === 'p') as ReactElement<{ children?: ReactNode; dir?: string }> | undefined;
  const tools = kids.filter((c) => c !== subEl);
  return (
    <header className="page-head">
      <div>
        <p className="crumbs">{trail.join(' / ')}</p>
        <h1>{title}</h1>
        {sub ? <p className="sub">{sub}</p> : subEl && <p className="sub" dir={subEl.props.dir}>{subEl.props.children}</p>}
      </div>
      {tools.length > 0 && <div className="tools">{tools}</div>}
    </header>
  );
}

/** قائمة اختيار بثيم الموقع بدل قائمة النظام: زر ثم قائمة خيارات، بلوحة المفاتيح ودون خروج من الصفحة. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange(v: T): void }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    const list = box.current?.querySelector<HTMLElement>('.choice-list');
    // تُفتح للأعلى إن لم يتسع لها ما تحت الزر.
    if (list && box.current) { const r = box.current.getBoundingClientRect(); setUp(innerHeight - r.bottom < Math.min(list.scrollHeight, 288) + 16 && r.top > innerHeight - r.bottom); }
    const picked = box.current?.querySelector<HTMLElement>('[aria-selected=true]');
    picked?.focus(); picked?.scrollIntoView({ block: 'nearest' });
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const move = (e: React.KeyboardEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); box.current?.querySelector<HTMLElement>('button')?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, at + 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, at - 1)]?.focus(); }
  };
  return (
    <div className={up ? 'choice is-up' : 'choice'} ref={box} onKeyDown={move}>
      <button type="button" className="choice-btn" aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-label={label} onClick={() => setOpen(!open)}>
        <span>{current?.label ?? ''}</span><ChevronDown size={16} aria-hidden />
      </button>
      {open && <ul className="choice-list" id={id} role="listbox" aria-label={label}>{options.map((o) => (
        <li key={o.value} role="option" tabIndex={-1} aria-selected={o.value === value} onClick={() => { onChange(o.value); setOpen(false); box.current?.querySelector<HTMLElement>('button')?.focus(); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); (e.currentTarget as HTMLElement).click(); } }}>
          <span>{o.label}</span>{o.value === value && <Check size={16} aria-hidden />}</li>
      ))}</ul>}
    </div>
  );
}

const textOf = (node: ReactNode): string => Children.toArray(node).map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : isValidElement(c) ? textOf((c.props as { children?: ReactNode }).children) : '')).join('');
function optionsOf(children: ReactNode): { value: string; label: string }[] {
  return Children.toArray(children).flatMap((c) => {
    if (!isValidElement(c)) return [];
    const el = c as ReactElement<{ value?: string; children?: ReactNode }>;
    if (el.type === 'option') return [{ value: String(el.props.value ?? textOf(el.props.children)), label: textOf(el.props.children) }];
    return optionsOf(el.props.children);
  });
}
/** بديل مباشر لـ <select>: نفس الخصائص (value وonChange وaria-label) والخيارات <option>، لكن القائمة بثيم الموقع. */
export function Select({ value, onChange, children, 'aria-label': label }: { value: string; onChange(e: ChangeEvent<HTMLSelectElement>): void; children: ReactNode; 'aria-label'?: string }) {
  const { t } = usePrefs();
  const options = optionsOf(children);
  return <Choice<string> label={label ?? t('choose')} value={value} options={options} onChange={(v) => onChange({ target: { value: v } } as ChangeEvent<HTMLSelectElement>)} />;
}
