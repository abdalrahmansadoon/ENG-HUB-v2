import { usePrefs } from '../../ui/prefs';

/** بطاقة النتيجة (كحلية بتسمية Mono كما في الهوية): المنجز من مهام اليوم. */
export default function Gauge({ value, total }: { value: number; total: number }) {
  const { t } = usePrefs();
  const ratio = total ? Math.min(value / total, 1) : 0;
  return (
    <div className="dayres" {...(total ? { role: 'meter', 'aria-label': t('doneCount'), 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': value } : {})}>
      <span className="dayres-tag">TODAY</span>
      {total ? (
        <>
          <p className="dayres-value"><bdi dir="ltr">{value}<small>/{total}</small></bdi></p>
          <i className="dayres-bar"><i style={{ inlineSize: `${ratio * 100}%` }} /></i>
          <p className="dayres-label">{t('doneCount')}</p>
        </>
      ) : <p className="dayres-label">{t('noTodayTasks')}</p>}
    </div>
  );
}
