import { describe, expect, it } from 'vitest';
import type { Task } from '../src/data/types';
import { MAX, remindersFor } from '../src/lib/reminders';

const task = (id: string, dueDate: string, extra: Partial<Task> = {}): Task => ({ id, title: `مهمة ${id}`, details: '', subjectId: 's', dueDate, audience: ['all'], createdBy: 'boss', createdAt: 1, ...extra });
const NOW = new Date(2026, 11, 2, 9).getTime();
const base = { uid: 'sara', today: '2026-12-02', now: NOW };

describe('تذكيرات المواعيد', () => {
  it('تذكيران لكل مهمة مفتوحة: مساء اليوم السابق وصباح الموعد', () => {
    const list = remindersFor({ ...base, tasks: [task('a', '2026-12-04')], responses: { a: [] } });
    expect(list.map((r) => [r.id, new Date(r.at).getDate(), new Date(r.at).getHours()])).toEqual([['a:2026-12-04:eve', 3, 18], ['a:2026-12-04:day', 4, 8]]);
    expect(list[0].text.en.title).toBe('Due tomorrow');
    expect(list[0].to).toBe('/tasks/a');
  });
  it('لا تذكير بما مضى وقته، ولا بما أُنجز أو أُلغي أو لغيري أو قبل معرفة الردود', () => {
    const tasks = [task('today', '2026-12-02'), task('done', '2026-12-05'), task('off', '2026-12-05', { cancelled: true }), task('other', '2026-12-05', { audience: ['omar'] }), task('unknown', '2026-12-05'), task('late', '2026-12-01'), task('far', '2027-03-01')];
    const list = remindersFor({ ...base, tasks, responses: { today: [], done: [{ id: 'sara', status: 'submitted' }], off: [], other: [], late: [], far: [] } });
    expect(list.map((r) => r.id)).toEqual([]);
  });
  it('المهمة الشخصية تُذكّر ما لم تُنجز', () => {
    const open = remindersFor({ ...base, tasks: [task('p', '2026-12-03', { personal: true })], responses: {} });
    expect(open.map((r) => r.to)).toEqual(['/tasks/p/p', '/tasks/p/p']);
    expect(remindersFor({ ...base, tasks: [task('p', '2026-12-03', { personal: true, done: true })], responses: {} })).toEqual([]);
  });
  it('لا تتجاوز الحد الأقصى', () => {
    const tasks = Array.from({ length: 30 }, (_, i) => task(`t${i}`, '2026-12-10'));
    const responses = Object.fromEntries(tasks.map((x) => [x.id, []]));
    expect(remindersFor({ ...base, tasks, responses })).toHaveLength(MAX);
  });
});
