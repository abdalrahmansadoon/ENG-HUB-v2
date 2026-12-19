import type { Difficulty } from '../../data/types';
import type { Key } from '../../lib/i18n';

export const difficultyKeys: Record<Difficulty, Key> = { easy: 'dfEasy', medium: 'dfMedium', hard: 'dfHard' };
export const ratingKeys: Key[] = ['rtAgain', 'rtHard', 'rtGood', 'rtEasy'];

type T = (key: Key) => string;
const fill = (s: string, n: number) => s.replace('{n}', String(n));
/** «بعد 3 أيام» أو «بعد أسبوع»: فاصل المراجعة التالية بكلمات. */
export function inLabel(t: T, days: number): string {
  if (days <= 0) return t('eInNow');
  if (days === 1) return t('eInTomorrow');
  if (days === 7) return t('eInWeek');
  if (days >= 30) return t('eInMonth');
  if (days > 7 && days % 7 === 0) return fill(t('eInWeeks'), days / 7);
  return fill(t(days <= 10 ? 'eInDays' : 'eInDay'), days);
}
/** منذ متى: اليوم، أمس، قبل n أيام. */
export function agoLabel(t: T, at: number, now = Date.now()): string {
  const d = Math.max(0, Math.floor((now - at) / 864e5));
  if (d === 0) return t('eToday');
  if (d === 1) return t('eYesterday');
  return fill(t(d <= 10 ? 'eAgoDays' : 'eAgoDay'), d);
}
