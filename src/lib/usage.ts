import type { DayUse } from '../data/types';

/** أقسام الموقع التي يُحسب فيها وقت الاستعمال. */
export const areas = ['home', 'subjects', 'tasks', 'chat', 'quizzes', 'study', 'other'] as const;
export type Area = (typeof areas)[number];
export type Counts = Record<Area, number>;

const map: Record<string, Area> = {
  '': 'home', subjects: 'subjects', tasks: 'tasks', calendar: 'tasks', chat: 'chat', quizzes: 'quizzes',
  study: 'study', notes: 'study', cards: 'study', stats: 'study',
};
/** القسم من مسار الصفحة (HashRouter): أول جزء منه. */
export const areaOf = (pathname: string): Area => map[pathname.split('/').filter(Boolean)[0] ?? ''] ?? 'other';

/** تاريخ اليوم بتوقيت الجهاز YYYY-MM-DD، وهو معرف مستند اليوم. */
export function dayKeyOf(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const emptyCounts = (): Counts => ({ home: 0, subjects: 0, tasks: 0, chat: 0, quizzes: 0, study: 0, other: 0 });

/** يضيف ما تراكم إلى مستند اليوم الحالي. السقف اليومي 86400 ثانية يوافق القواعد. */
export function mergeDay(current: Partial<DayUse> | null, add: Counts, opens: number): Omit<DayUse, 'id' | 'at'> {
  const out = { seconds: 0, opens: Math.min((current?.opens ?? 0) + opens, 1000), ...emptyCounts() };
  for (const a of areas) out[a] = Math.min((current?.[a] ?? 0) + add[a], 86400);
  out.seconds = Math.min(areas.reduce((n, a) => n + out[a], 0), 86400);
  return out;
}

export interface UsageSummary { days: number; seconds: number; opens: number; byArea: Counts; last7: number; first: string; last: string }
/** ملخص الأيام: عدد أيام الاستعمال وإجمالي الوقت وتوزيعه على الأقسام ووقت آخر 7 أيام. now للاختبار. */
export function summarize(days: DayUse[], now = Date.now()): UsageSummary {
  const used = days.filter((d) => d.seconds > 0 || d.opens > 0).sort((a, b) => a.id.localeCompare(b.id));
  const week = dayKeyOf(now - 6 * 864e5);
  const byArea = emptyCounts();
  let seconds = 0, opens = 0, last7 = 0;
  for (const d of used) {
    seconds += d.seconds; opens += d.opens;
    for (const a of areas) byArea[a] += d[a] ?? 0;
    if (d.id >= week) last7 += d.seconds;
  }
  return { days: used.length, seconds, opens, byArea, last7, first: used[0]?.id ?? '', last: used[used.length - 1]?.id ?? '' };
}

/** ساعات ودقائق: [ساعات، دقائق]. أقل من دقيقة تُعدّ صفراً. */
export const hoursMinutes = (seconds: number): [number, number] => [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60)];
