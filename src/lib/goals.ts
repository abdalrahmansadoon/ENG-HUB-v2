import type { StudySession } from '../data/types';
import { minutesBetween, weekStart } from './planner';
import { addDays } from './dates';

/** هدف الأسبوع بالدقائق لكل مادة؛ يقبل أي قيمة محفوظة ويعيد خريطة سليمة. */
export function normalizeGoals(raw: unknown): Record<string, number> {
  const map = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(map)) {
    const n = Math.round(Number(v));
    if (id && Number.isFinite(n) && n > 0) out[id] = Math.min(n, 6000);
  }
  return out;
}

export interface GoalRow { subjectId: string; goal: number; done: number; percent: number }

/** تقدم هذا الأسبوع (يبدأ السبت) نحو هدف كل مادة. */
export function weekProgress(sessions: StudySession[], goals: Record<string, number>, day: string): GoalRow[] {
  const from = weekStart(day), to = addDays(from, 6);
  return Object.entries(goals).map(([subjectId, goal]) => {
    const done = minutesBetween(sessions.filter((s) => s.subjectId === subjectId), from, to);
    return { subjectId, goal, done, percent: Math.min(100, Math.round((done / goal) * 100)) };
  }).sort((a, b) => a.percent - b.percent);
}

/** دقائق بصيغة «س:دد» */
export const hoursOf = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
