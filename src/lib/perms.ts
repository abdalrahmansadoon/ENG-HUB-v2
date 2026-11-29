import type { MemberStatus, Perm, Staff } from '../data/types';

export const PERMS: Perm[] = ['content', 'tasks', 'quizzes', 'announce', 'chat', 'members'];
/** صلاحيات يمكن حصرها في مواد محددة. */
export const SCOPED: Perm[] = ['content', 'tasks', 'quizzes'];

/**
 * يطابق can وcanFor في firestore.rules.
 * دون subjectId: هل له الصلاحية أصلاً. ومعه: هل تشمل هذه المادة ('' = عام).
 */
export function allows(isAdmin: boolean, staff: Pick<Staff, 'perms' | 'subjects'> | null, perm: Perm, subjectId?: string): boolean {
  if (isAdmin) return true;
  if (!staff?.perms.includes(perm)) return false;
  if (subjectId === undefined || !SCOPED.includes(perm)) return true;
  return !staff.subjects.length || staff.subjects.includes(subjectId);
}

export type Gate = 'ok' | 'join' | 'pending' | 'suspended';
/** من يدخل المنصة. يطابق member() في firestore.rules. */
export function gateOf({ status, approval, isAdmin, isStaff }: { status?: MemberStatus; approval: boolean; isAdmin: boolean; isStaff: boolean }): Gate {
  if (isAdmin) return 'ok';
  if (status === 'suspended') return 'suspended';
  if (status === 'active' || !approval || isStaff) return 'ok';
  return status === 'pending' ? 'pending' : 'join';
}
