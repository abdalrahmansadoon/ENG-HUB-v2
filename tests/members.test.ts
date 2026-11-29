import { describe, expect, it } from 'vitest';
import type { Member, Profile, Staff } from '../src/data/types';
import { chunks, directoryOf } from '../src/lib/members';
import { allows, gateOf } from '../src/lib/perms';

const profile = (id: string, name: string): Profile => ({ id, name, photoURL: '' });
const member = (id: string, status: Member['status'], name = id): Member => ({ id, status, name, email: `${id}@x.test`, at: 1, by: id });
const helper = (id: string, perms: Staff['perms'], subjects: string[] = []): Staff => ({ id, name: id, perms, subjects, at: 1, by: 'boss' });

describe('صلاحيات المشرف المساعد', () => {
  it('المشرف الكامل يحق له كل شيء، والطالب لا شيء', () => {
    expect(allows(true, null, 'members', 'x')).toBe(true);
    expect(allows(false, null, 'content')).toBe(false);
  });
  it('النطاق يحصر المحتوى والمهام والاختبارات في مواده', () => {
    const staff = helper('o', ['tasks', 'chat'], ['calc']);
    expect(allows(false, staff, 'tasks')).toBe(true);
    expect(allows(false, staff, 'tasks', 'calc')).toBe(true);
    expect(allows(false, staff, 'tasks', 'phys')).toBe(false);
    expect(allows(false, staff, 'tasks', '')).toBe(false);
    expect(allows(false, staff, 'chat', 'phys')).toBe(true);
    expect(allows(false, staff, 'quizzes', 'calc')).toBe(false);
  });
  it('القائمة الفارغة تعني كل المواد', () => {
    expect(allows(false, helper('o', ['content']), 'content', '')).toBe(true);
  });
});

describe('من يدخل المنصة', () => {
  const gate = (status: Member['status'] | undefined, approval: boolean, isAdmin = false, isStaff = false) => gateOf({ status, approval, isAdmin, isStaff });
  it('دون اشتراط الموافقة يدخل الجميع عدا الموقوف', () => {
    expect(gate(undefined, false)).toBe('ok');
    expect(gate('pending', false)).toBe('ok');
    expect(gate('suspended', false)).toBe('suspended');
  });
  it('عند اشتراطها: المقبول والمشرف المساعد فقط', () => {
    expect(gate(undefined, true)).toBe('join');
    expect(gate('pending', true)).toBe('pending');
    expect(gate('active', true)).toBe('ok');
    expect(gate(undefined, true, false, true)).toBe('ok');
    expect(gate('suspended', true, false, true)).toBe('suspended');
    expect(gate('suspended', true, true)).toBe('ok');
  });
});

describe('دليل الأعضاء', () => {
  const profiles = [profile('boss', 'Boss'), profile('a', 'Adam'), profile('b', 'Basma'), profile('c', 'Cairo'), profile('d', 'Dina')];
  const members = [member('b', 'pending'), member('c', 'suspended'), member('boss', 'suspended')];
  const staff = [helper('d', ['chat'])];
  it('يحسب الحالة الفعلية ويقدّم المنتظرين', () => {
    const list = directoryOf({ profiles, members, staff, approval: true, adminId: 'boss' });
    expect(list.map((x) => [x.id, x.status])).toEqual([['b', 'pending'], ['a', 'outside'], ['boss', 'active'], ['d', 'active'], ['c', 'suspended']]);
    expect(list.find((x) => x.id === 'b')?.email).toBe('b@x.test');
  });
  it('دون اشتراط الموافقة يظهر غير الموقوف نشطاً', () => {
    const list = directoryOf({ profiles, members, staff, approval: false });
    expect(list.filter((x) => x.status === 'active').map((x) => x.id).sort()).toEqual(['a', 'b', 'd']);
  });
  it('يقسم الدفعات الكبيرة', () => {
    expect(chunks(Array.from({ length: 5 }, (_, i) => i), 2)).toEqual([[0, 1], [2, 3], [4]]);
    expect(chunks([], 2)).toEqual([]);
  });
});
