import type { Announcement, Quiz, StudySession, Task } from '../../data/types';
import { clockKey, toKey } from '../../lib/dates';

export type EventKind = 'task' | 'session' | 'announcement' | 'quiz';
export interface CalendarEvent {
  key: string; kind: EventKind; day: string; time: string; title: string; subjectId: string; done: boolean;
  task?: Task; session?: StudySession; announcement?: Announcement; quiz?: Quiz;
}

/** يجمع المهام والجلسات ومواعيد الإعلانات حسب اليوم. */
export function eventsByDay(
  tasks: Task[], sessions: StudySession[], announcements: Announcement[], isDone: (task: Task) => boolean, quizzes: Quiz[] = [],
): Record<string, CalendarEvent[]> {
  const days: Record<string, CalendarEvent[]> = {};
  const add = (event: CalendarEvent) => (days[event.day] ??= []).push(event);
  for (const a of announcements) if (a.date) add({ key: `a:${a.id}`, kind: 'announcement', day: a.date, time: '', title: a.title, subjectId: a.subjectId, done: false, announcement: a });
  for (const t of tasks) if (!t.cancelled) add({ key: `t:${t.id}`, kind: 'task', day: t.dueDate, time: '', title: t.title, subjectId: t.subjectId, done: isDone(t), task: t });
  for (const s of sessions) if (s.status !== 'skipped') add({ key: `s:${s.id}`, kind: 'session', day: s.date, time: s.start, title: s.goal, subjectId: s.subjectId, done: s.status === 'done', session: s });
  // الاختبار في يوم إغلاقه (أو فتحه إن لم يكن له إغلاق)
  for (const q of quizzes) {
    const at = q.closesAt || q.opensAt;
    if (at) add({ key: `q:${q.id}`, kind: 'quiz', day: toKey(new Date(at)), time: clockKey(at), title: q.title, subjectId: q.subjectId, done: false, quiz: q });
  }
  // الإعلانات أولاً ثم المهام ثم الجلسات بوقتها.
  const order: EventKind[] = ['announcement', 'quiz', 'task', 'session'];
  for (const list of Object.values(days)) list.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.time.localeCompare(b.time));
  return days;
}
