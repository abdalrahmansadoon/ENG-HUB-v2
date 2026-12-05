import type { Account, Member, MemberStatus, Profile, Staff } from '../data/types';

/** 'outside': لم يطلب الانضمام بعد والموافقة مطلوبة. */
export type EntryStatus = MemberStatus | 'outside';
export interface Entry {
  id: string; name: string; photoURL: string; email: string; status: EntryStatus; staff: Staff | null;
  /** له مستند حالة */
  recorded: boolean;
  /** وقت آخر قرار أو طلب */
  at: number;
  /** من مستند الحساب (القواعد 9): بريد Google إن سُجّل به، أول ظهور وآخر ظهور (0 = غير معروف) */
  googleEmail: string; firstSeen: number; lastSeen: number;
}
const rank: Record<EntryStatus, number> = { pending: 0, outside: 1, active: 2, suspended: 3 };

/** يدمج الملفات الشخصية مع الحالات والصلاحيات. المنتظرون أولاً ثم بالاسم. adminId: المشرف الكامل الحالي لا تقيده الحالة. */
export function directoryOf({ profiles, members, staff, approval, adminId = '', accounts = [] }: { profiles: Profile[]; members: Member[]; staff: Staff[]; approval: boolean; adminId?: string; accounts?: Account[] }): Entry[] {
  const ids = [...new Set([...profiles.map((p) => p.id), ...members.map((m) => m.id), ...accounts.map((a) => a.id)])];
  return ids.map((id): Entry => {
    const profile = profiles.find((p) => p.id === id);
    const member = members.find((m) => m.id === id);
    const account = accounts.find((a) => a.id === id);
    const role = staff.find((s) => s.id === id) ?? null;
    // المشرف المساعد يدخل دون قبول منفصل، والمشرف الكامل لا تقيده الحالة.
    const status: EntryStatus = id === adminId ? 'active' : member?.status === 'suspended' ? 'suspended' : member?.status === 'active' || !approval || role ? 'active' : member ? 'pending' : 'outside';
    return { id, name: profile?.name ?? member?.name ?? '', photoURL: profile?.photoURL ?? '', email: member?.email || account?.email || '', status, staff: role, recorded: Boolean(member), at: member?.at ?? 0, googleEmail: account?.googleEmail ?? '', firstSeen: account?.firstSeen ?? 0, lastSeen: account?.lastSeen ?? 0 };
  }).sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, 'ar'));
}

/** المستندات التي تُقبل بها دفعة من الأعضاء، مقسمة حتى لا تتجاوز حد الدفعة الواحدة. */
export function chunks<T>(list: T[], size = 400): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}

const DAY_MS = 86_400_000;
/** عضو نشط لم نرَه منذ أيام (أو لم يُسجَّل دخوله بعد التفعيل). */
export const isIdle = (entry: Entry, now: number, days = 14) =>
  entry.status === 'active' && (entry.lastSeen === 0 || now - entry.lastSeen > days * DAY_MS);

/** كم عضواً نشطاً دخل اليوم أو هذا الأسبوع، وكم لم يُرَ منذ أسبوعين. */
export function activityCounts(entries: Entry[], now: number) {
  const active = entries.filter((e) => e.status === 'active');
  const within = (days: number) => active.filter((e) => e.lastSeen > 0 && now - e.lastSeen <= days * DAY_MS).length;
  return { total: active.length, day: within(1), week: within(7), idle: active.filter((e) => isIdle(e, now)).length };
}
