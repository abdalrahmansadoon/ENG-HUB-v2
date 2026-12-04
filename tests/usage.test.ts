import { describe, expect, it } from 'vitest';
import type { DayUse } from '../src/data/types';
import { areaOf, dayKeyOf, emptyCounts, hoursMinutes, mergeDay, summarize } from '../src/lib/usage';

const day = (id: string, extra: Partial<DayUse> = {}): DayUse => ({ id, seconds: 0, opens: 0, home: 0, subjects: 0, tasks: 0, chat: 0, quizzes: 0, study: 0, other: 0, at: 0, ...extra });

describe('استعمال الموقع', () => {
  it('القسم من المسار', () => {
    expect(areaOf('/')).toBe('home');
    expect(areaOf('/subjects/calc/items/i1')).toBe('subjects');
    expect(areaOf('/chat/general')).toBe('chat');
    expect(areaOf('/notes/x')).toBe('study');
    expect(areaOf('/calendar')).toBe('tasks');
    expect(areaOf('/profile')).toBe('other');
  });
  it('معرف اليوم بتوقيت الجهاز', () => {
    expect(dayKeyOf(new Date(2026, 11, 3, 23, 59).getTime())).toBe('2026-12-03');
    expect(dayKeyOf(new Date(2026, 0, 5, 0, 1).getTime())).toBe('2026-01-05');
  });
  it('الدمج يجمع ولا يتجاوز سقف اليوم', () => {
    const merged = mergeDay({ seconds: 60, opens: 1, chat: 60 }, { ...emptyCounts(), chat: 30, home: 10 }, 1);
    expect(merged).toMatchObject({ chat: 90, home: 10, seconds: 100, opens: 2 });
    expect(mergeDay(null, { ...emptyCounts(), chat: 99999 }, 0).seconds).toBe(86400);
  });
  it('الملخص: الأيام المستعملة فقط، وآخر 7 أيام', () => {
    const now = new Date(2026, 11, 10, 12).getTime();
    const s = summarize([day('2026-12-10', { seconds: 600, opens: 2, chat: 600 }), day('2026-12-01', { seconds: 300, opens: 1, subjects: 300 }), day('2026-11-30')], now);
    expect(s).toMatchObject({ days: 2, seconds: 900, opens: 3, last7: 600, first: '2026-12-01', last: '2026-12-10' });
    expect(s.byArea).toMatchObject({ chat: 600, subjects: 300 });
  });
  it('الساعات والدقائق', () => { expect(hoursMinutes(3725)).toEqual([1, 2]); expect(hoursMinutes(59)).toEqual([0, 0]); });
});

import { parseAuthExport } from '../src/lib/authExport';
describe('استيراد حسابات Authentication', () => {
  it('يقرأ البريد وجوجل والتواريخ ويتجاهل الباقي', () => {
    const json = JSON.stringify({ users: [
      { localId: 'a', email: 'a@x.com', createdAt: '1000', lastSignedInAt: '2000', providerUserInfo: [{ providerId: 'google.com', email: 'a@gmail.com' }, { providerId: 'facebook.com' }] },
      { localId: 'b', email: 'b@x.com', createdAt: '500', providerUserInfo: [{ providerId: 'password' }] },
      { localId: 'c' },
    ] });
    const list = parseAuthExport(json);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ id: 'a', googleEmail: 'a@gmail.com', providers: ['google.com'], firstSeen: 1000, lastSeen: 2000 });
    expect(list[1]).toMatchObject({ id: 'b', googleEmail: '', providers: ['password'], lastSeen: 500 });
    expect(parseAuthExport('ليس json')).toEqual([]);
  });
});
