import type { Key, Lang } from '../../lib/i18n';
import { previewOf } from '../../lib/chat';
import type { Message } from '../../data/types';
import { addDays, formatShort, formatTime, toKey, today, weekday } from '../../lib/dates';

/** وقت آخر رسالة في القائمة: الساعة اليوم، ثم أمس، ثم اسم اليوم، ثم التاريخ. */
export function listTime(ms: number, lang: Lang, t: (k: Key) => string) {
  const key = toKey(new Date(ms));
  if (key === today()) return formatTime(ms, lang);
  if (key === addDays(today(), -1)) return t('cYesterday');
  if (key > addDays(today(), -7)) return weekday(key, lang);
  return formatShort(ms, lang);
}
export function dayLabel(ms: number, lang: Lang, t: (k: Key) => string) {
  const key = toKey(new Date(ms));
  if (key === today()) return t('cToday');
  if (key === addDays(today(), -1)) return t('cYesterday');
  if (key > addDays(today(), -7)) return weekday(key, lang);
  return formatShort(ms, lang);
}
/** سطر مختصر يمثل الرسالة في القائمة والردود والمثبتة. */
export function summary(m: Message, t: (k: Key) => string) {
  const p = previewOf(m);
  return p.text || t(p.kind === 'image' ? 'cPhoto' : p.kind === 'file' ? 'cFile' : p.kind === 'voice' ? 'cVoiceMessage' : 'cShared');
}
