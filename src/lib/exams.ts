import type { Announcement } from '../data/types';
import { daysBetween } from './dates';

export interface ExamPlan { id: string; title: string; date: string; subjectId: string; days: number; total: number; done: number; percent: number; perDay: number }

/** خطة الامتحانات القادمة: الأيام المتبقية ونسبة الجاهزية وعدد المحاضرات المطلوب مشاهدتها يومياً. */
export function examPlans(
  exams: Announcement[], lectures: { id: string; subjectId: string }[], studied: Set<string>, now: string,
): ExamPlan[] {
  return exams
    .filter((a) => a.kind === 'exam' && a.date && a.date >= now)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => {
      // امتحان بلا مادة محددة يُحسب على كل المحاضرات
      const own = a.subjectId ? lectures.filter((l) => l.subjectId === a.subjectId) : lectures;
      const done = own.filter((l) => studied.has(l.id)).length;
      const days = daysBetween(now, a.date);
      const left = own.length - done;
      return {
        id: a.id, title: a.title, date: a.date, subjectId: a.subjectId, days, total: own.length, done,
        percent: own.length ? Math.round((done / own.length) * 100) : 0,
        perDay: left > 0 ? Math.ceil(left / Math.max(days, 1)) : 0,
      };
    });
}
