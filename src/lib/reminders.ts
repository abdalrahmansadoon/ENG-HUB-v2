/** تذكيرات مواعيد المهام التي يرسلها خادم الإشعارات في وقتها، حتى والتطبيق مغلق. */
import type { Task, TaskResponse } from '../data/types';

export interface Reminder { id: string; at: number; to: string; text: Record<'ar' | 'en', { title: string; body: string }> }

/** كم يوماً قبل الموعد نسجل التذكير. أبعد من هذا يُسجل حين يقترب. */
export const AHEAD_DAYS = 14;
export const MAX = 30;
const closed = ['done', 'declined', 'submitted', 'review'];
const at = (day: string, shift: number, hour: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d + shift, hour).getTime(); };

/** تذكيران لكل مهمة مفتوحة: مساء اليوم السابق، وصباح يوم التسليم بالتوقيت المحلي للجهاز. */
export function remindersFor({ uid, today, now, tasks, responses }: {
  uid: string; today: string; now: number; tasks: Task[]; responses: Record<string, Pick<TaskResponse, 'id' | 'status'>[] | undefined>;
}): Reminder[] {
  const last = new Date(at(today, AHEAD_DAYS, 0)).toISOString().slice(0, 10);
  const list: Reminder[] = [];
  for (const task of tasks) {
    if (task.cancelled || !task.dueDate || task.dueDate < today || task.dueDate > last) continue;
    if (!(task.audience.includes('all') || task.audience.includes(uid))) continue;
    const mine = responses[task.id];
    // لا نذكّر قبل معرفة ردود المهمة، ولا بما أُنجز.
    if (task.personal ? task.done : !mine || closed.includes(mine.find((r) => r.id === uid)?.status ?? '')) continue;
    const to = `${task.personal ? '/tasks/p/' : '/tasks/'}${task.id}`;
    const body = task.title.slice(0, 150);
    const make = (when: string, time: number, ar: string, en: string): Reminder | null => (time > now
      ? { id: `${task.id}:${task.dueDate}:${when}`, at: time, to, text: { ar: { title: ar, body }, en: { title: en, body } } } : null);
    for (const r of [
      make('eve', at(task.dueDate, -1, 18), 'موعد تسليم غداً', 'Due tomorrow'),
      make('day', at(task.dueDate, 0, 8), 'موعد تسليم اليوم', 'Due today'),
    ]) if (r) list.push(r);
  }
  return list.sort((a, b) => a.at - b.at).slice(0, MAX);
}
