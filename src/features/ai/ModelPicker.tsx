import { aiModels, modelOf, type AiModelKey } from '../../lib/aiModels';
import { usePrefs } from '../../ui/prefs';

/** اختيار الموديل: يمكن تبديله في أي لحظة، والمحادثة كاملة تنتقل معه. */
export default function ModelPicker({ value, onChange, models = aiModels, disabled }: { value: string; onChange(key: AiModelKey): void; models?: readonly (typeof aiModels)[number][]; disabled?: boolean }) {
  const { t, lang } = usePrefs();
  const i = lang === 'en' ? 1 : 0;
  const current = modelOf(value);
  return (
    <div className="ai-models">
      <div className="ai-model-row" role="radiogroup" aria-label={t('aiModelLabel')}>
        {models.map((m) => (
          <button key={m.key} type="button" role="radio" aria-checked={m.key === current.key} disabled={disabled} className="ai-model" onClick={() => onChange(m.key)}>
            <span>{m.name[i]}</span><small className="ai-cost"><bdi>{m.cost}</bdi> {t('aiPointsUnit')}</small>
          </button>
        ))}
      </div>
      <p className="muted ai-model-hint">{current.hint[i]}</p>
    </div>
  );
}
