import { useCollection, useSession } from '../../data/context';
import type { DayUse } from '../../data/types';
import { formatShort } from '../../lib/dates';
import { areas, hoursMinutes, summarize } from '../../lib/usage';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** مدة مقروءة: «2س 5د» أو «أقل من دقيقة». */
export function useDuration() {
  const { t } = usePrefs();
  return (seconds: number) => {
    const [h, m] = hoursMinutes(seconds);
    return h || m ? `${h ? `${h}${t('actH')} ` : ''}${m}${t('actM')}` : t('actLess');
  };
}

/** نشاط عضو على المنصة منذ أول ظهور: أيام وإجمالي وقت وتوزيع على الأقسام وآخر الأيام. للمشرف ولصاحب الحساب. */
export default function ActivityPanel({ uid, firstSeen }: { uid: string; firstSeen: number }) {
  const { rules9, rules9Old, isAdmin } = useSession();
  const { t, lang } = usePrefs();
  const dur = useDuration();
  const days = useCollection<DayUse>(rules9 ? `accounts/${uid}/days` : null);
  if (!rules9) return rules9Old && isAdmin ? <p className="notice">{t('actNeedsRules')}</p> : null;
  if (days.loading || days.error) return <Status loading={days.loading} error={days.error} />;
  const sum = summarize(days.data);
  const top = Math.max(1, ...areas.map((a) => sum.byArea[a]));
  const recent = [...days.data].filter((d) => d.seconds > 0).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 14);
  return (
    <section className="c-section activity" aria-label={t('actTitle')}>
      <h3>{t('actTitle')}</h3>
      {!sum.days ? <p className="muted">{t('actEmpty')}</p> : <>
        <dl className="act-stats">
          <div><dt>{t('actDays')}</dt><dd><bdi>{sum.days}</bdi></dd></div>
          <div><dt>{t('actTotal')}</dt><dd><bdi>{dur(sum.seconds)}</bdi></dd></div>
          <div><dt>{t('actWeek')}</dt><dd><bdi>{dur(sum.last7)}</bdi></dd></div>
          <div><dt>{t('actOpens')}</dt><dd><bdi>{sum.opens}</bdi></dd></div>
        </dl>
        {firstSeen > 0 && <p className="muted">{t('accFirstSeen')}: <bdi>{formatShort(firstSeen, lang)}</bdi></p>}
        <h4>{t('actByArea')}</h4>
        <ul className="act-areas">{areas.filter((a) => sum.byArea[a] > 0).sort((a, b) => sum.byArea[b] - sum.byArea[a]).map((a) => (
          <li key={a}><span>{t(`area_${a}` as 'area_home')}</span><span className="act-bar" aria-hidden><i style={{ width: `${(sum.byArea[a] / top) * 100}%` }} /></span><bdi>{dur(sum.byArea[a])}</bdi></li>
        ))}</ul>
        <h4>{t('actRecent')}</h4>
        <ul className="act-days">{recent.map((d) => <li key={d.id}><bdi dir="ltr">{d.id}</bdi><bdi>{dur(d.seconds)}</bdi></li>)}</ul>
      </>}
      <p className="muted small-note">{t('actSince')}</p>
    </section>
  );
}
