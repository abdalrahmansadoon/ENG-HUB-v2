import { NIcon } from '../../ui/brandIcons';
import { usePrefs } from '../../ui/prefs';

export type ViewMode = 'rows' | 'grid';

/** مبدّل طريقة العرض (صفوف / مصفوفة) المشترك بين المهام والمقررات والملفات. */
export default function ViewToggle({ value, onChange }: { value: ViewMode; onChange(v: ViewMode): void }) {
  const { t } = usePrefs();
  return (
    <div className="segmented g1-view" role="group" aria-label={t('g1ViewMode')}>
      <span className="seg-label">{t('g1ViewMode')}</span>
      <button type="button" aria-pressed={value === 'rows'} onClick={() => onChange('rows')}><NIcon name="list" size={16} aria-hidden />{t('g1Rows')}</button>
      <button type="button" aria-pressed={value === 'grid'} onClick={() => onChange('grid')}><NIcon name="grid" size={16} aria-hidden />{t('g1Matrix')}</button>
    </div>
  );
}
