import { Check, ChevronDown, Eye, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { aiModels, modelOf, type AiModelKey } from '../../lib/aiModels';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** زر الموديل الحالي (اسم وتكلفة) يفتح قائمة بالموديلات وشرح كل واحد؛ التبديل ممكن في أي لحظة والمحادثة كاملة تنتقل معه. */
export default function ModelPicker({ value, onChange, models = aiModels, disabled }: { value: string; onChange(key: AiModelKey): void; models?: readonly (typeof aiModels)[number][]; disabled?: boolean }) {
  const { t, lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const i = lang === 'en' ? 1 : 0;
  const current = modelOf(value);
  return (
    <>
      <button type="button" className="ai-model-btn" aria-haspopup="dialog" disabled={disabled} onClick={() => setOpen(true)}>
        <Sparkles size={16} aria-hidden />
        <span className="ai-model-name">{current.name[i]}</span>
        <small className="ai-cost"><bdi>{current.cost}</bdi> {t('aiPointsUnit')}</small>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <Dialog title={t('aiModelPick')} onClose={() => setOpen(false)} className="ai-picker">
          <p className="muted ai-picker-hint">{t('aiModelSwitchHint')}</p>
          <div className="ai-picker-list" role="radiogroup" aria-label={t('aiModelLabel')}>
            {models.map((m) => (
              <button key={m.key} type="button" role="radio" aria-checked={m.key === current.key} className="ai-pick" onClick={() => { onChange(m.key); setOpen(false); }}>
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
      )}
    </>
  );
}
