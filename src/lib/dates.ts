const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toKey(new Date());
const parse = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key: string, n: number) => { const d = parse(key); d.setDate(d.getDate() + n); return toKey(d); };

/** نظام الساعة: 12 (ص/م) افتراضياً أو 24، يختاره العضو من حسابه. */
export type Clock = '12' | '24';
let clock: Clock = '12';
export const setClock = (c: Clock) => { clock = c; };
export const useHour12 = () => clock === '12';

const locale = (lang: string) => (lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
export const formatDay = (key: string, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(parse(key));
export const formatTime = (ms: number, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { hour: 'numeric', minute: '2-digit', hour12: clock === '12' }).format(ms);
export const formatShort = (ms: number, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short' }).format(ms);
/** اسم اليوم وحده، مثل "الخميس" أو "Thu". */
export const weekday = (key: string, lang: string, width: 'long' | 'short' = 'long') =>
  new Intl.DateTimeFormat(locale(lang), { weekday: width }).format(parse(key));
export const formatDate = (key: string, lang: string) =>
  new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short' }).format(parse(key));
const dayNumber = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86_400_000; };
/** "غداً" أو "خلال 3 أيام" نسبةً إلى تاريخ مرجعي. */
export const relativeDay = (key: string, from: string, lang: string) =>
  new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto' }).format(dayNumber(key) - dayNumber(from), 'day');

/** 0 الأحد … 6 السبت */
export const weekdayIndex = (key: string) => parse(key).getDay();
export const startOfDay = (key: string) => parse(key).getTime();
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);
export const monthTitle = (key: string, lang: string) => new Intl.DateTimeFormat(locale(lang), { month: 'long', year: 'numeric' }).format(parse(key));
/** HH:mm بالتوقيت المحلي. */
export const clockKey = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/** "14:30" حسب لغة العرض. */
export const formatClock = (clock: string, lang: string) => {
  const [h, m] = clock.split(':').map(Number);
  return formatTime(new Date(2026, 0, 1, h, m).getTime(), lang);
};
