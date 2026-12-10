import { Check, ChevronDown, Eye } from '../../ui/brandIcons';
import { useEffect, useRef, useState } from 'react';
import { aiModels, modelOf, type AiModelKey } from '../../lib/aiModels';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

type Models = readonly (typeof aiModels)[number][];

/** قائمة الموديلات: اسم وشرح وتكلفة كل واحد؛ تُفتح من الشريط العلوي ومن فقاعة الجواب (إعادة بموديل آخر). */
function ModelList({ value, models, onPick }: { value: string; models: Models; onPick(key: AiModelKey): void }) {
  const { t, lang } = usePrefs();
  const i = lang === 'en' ? 1 : 0;
  return (
    <div className="ai-picker-list" role="radiogroup" aria-label={t('aiModelLabel')}>
      {models.map((m) => (
        <button key={m.key} type="button" role="radio" aria-checked={m.key === value} className="ai-pick" onClick={() => onPick(m.key)}>
          <span className="ai-pick-main">
            <strong>{m.name[i]}</strong>
            <small className="muted">{m.hint[i]}</small>
            {'vision' in m && <small className="ai-pick-tag"><Eye size={14} aria-hidden />{t('aiSeesImages')}</small>}
          </span>
          <span className="ai-pick-side"><bdi>{m.cost}</bdi> {t('aiPointsUnit')}</span>
          <Check size={20} className="ai-pick-check" aria-hidden />
        </button>
      ))}
    </div>
  );
}

export function ModelSheet({ title, value, models = aiModels, onPick, onClose, hint }: { title: string; value: string; models?: Models; onPick(key: AiModelKey): void; onClose(): void; hint?: string }) {
  const { t } = usePrefs();
  return (
    <Dialog title={title} onClose={onClose} className="ai-picker">
      <p className="muted ai-picker-hint">{hint ?? t('aiModelSwitchHint')}</p>
      <ModelList value={value} models={models} onPick={onPick} />
    </Dialog>
  );
}

/** زر الموديل الحالي (اسم وتكلفة) يفتح القائمة؛ الاختيار يسري على الأسئلة القادمة والمحادثة كاملة تنتقل معه. */
export default function ModelPicker({ value, onChange, models = aiModels, disabled }: { value: string; onChange(key: AiModelKey): void; models?: Models; disabled?: boolean }) {
  const { t, lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const current = modelOf(value);
  // على الشاشات العريضة قائمة منبثقة فوق الزر كما في Claude، وعلى الهاتف ورقة سفلية
  const wide = () => window.matchMedia('(min-width: 600px)').matches;
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (!open || !pop) return;
    const out = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', out); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', key); };
  }, [open, pop]);
  const pick = (k: AiModelKey) => { onChange(k); setOpen(false); };
  return (
    <div className="ai-model-wrap" ref={wrap}>
      <button type="button" className="ai-model-btn" aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => { setPop(wide()); setOpen((o) => !o); }}>
        <span className="ai-model-name">{current.name[lang === 'en' ? 1 : 0]}</span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && pop && <div className="ai-model-pop" role="dialog" aria-label={t('aiModelPick')}><p className="muted ai-picker-hint">{t('aiModelSwitchHint')}</p><ModelList value={current.key} models={models} onPick={pick} /></div>}
      {open && !pop && <ModelSheet title={t('aiModelPick')} value={current.key} models={models} onClose={() => setOpen(false)} onPick={pick} />}
    </div>
  );
}
