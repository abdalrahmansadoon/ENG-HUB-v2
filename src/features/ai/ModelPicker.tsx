import { Check, ChevronDown, Eye } from 'lucide-react';
import { useState } from 'react';
import { aiModels, modelOf, type AiModelKey } from '../../lib/aiModels';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import AiMark from './AiMark';

type Models = readonly (typeof aiModels)[number][];

/** قائمة الموديلات: اسم وشرح وتكلفة كل واحد؛ تُفتح من الشريط العلوي ومن فقاعة الجواب (إعادة بموديل آخر). */
export function ModelSheet({ title, value, models = aiModels, onPick, onClose, hint }: { title: string; value: string; models?: Models; onPick(key: AiModelKey): void; onClose(): void; hint?: string }) {
  const { t, lang } = usePrefs();
  const i = lang === 'en' ? 1 : 0;
  return (
    <Dialog title={title} onClose={onClose} className="ai-picker">
      <p className="muted ai-picker-hint">{hint ?? t('aiModelSwitchHint')}</p>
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
    </Dialog>
  );
}

/** زر الموديل الحالي (اسم وتكلفة) يفتح القائمة؛ الاختيار يسري على الأسئلة القادمة والمحادثة كاملة تنتقل معه. */
export default function ModelPicker({ value, onChange, models = aiModels, disabled }: { value: string; onChange(key: AiModelKey): void; models?: Models; disabled?: boolean }) {
  const { t, lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const current = modelOf(value);
  return (
    <>
      <button type="button" className="ai-model-btn" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
        <AiMark size="s" />
        <span className="ai-model-name">{current.name[lang === 'en' ? 1 : 0]}</span>
        <small className="ai-cost"><bdi>{current.cost}</bdi> {t('aiPointsUnit')}</small>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && <ModelSheet title={t('aiModelPick')} value={current.key} models={models} onClose={() => setOpen(false)} onPick={(k) => { onChange(k); setOpen(false); }} />}
    </>
  );
}
