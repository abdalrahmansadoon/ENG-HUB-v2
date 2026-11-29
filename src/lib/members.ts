import type { Member, MemberStatus, Profile, Staff } from '../data/types';

/** 'outside': لم يطلب الانضمام بعد والموافقة مطلوبة. */
export type EntryStatus = MemberStatus | 'outside';
export interface Entry {
  id: string; name: string; photoURL: string; email: string; status: EntryStatus; staff: Staff | null;
  /** له مستند حالة */
  recorded: boolean;
  /** وقت آخر قرار أو طلب */
  at: number;
}
const rank: Record<EntryStatus, number> = { pending: 0, outside: 1, active: 2, suspended: 3 };

/** يدمج الملفات الشخصية مع الحالات والصلاحيات. المنتظرون أولاً ثم بالاسم. adminId: المشرف الكامل الحالي لا تقيده الحالة. */
export function directoryOf({ profiles, members, staff, approval, adminId = '' }: { profiles: Profile[]; members: Member[]; staff: Staff[]; approval: boolean; adminId?: string }): Entry[] {
  const ids = [...new Set([...profiles.map((p) => p.id), ...members.map((m) => m.id)])];
  return ids.map((id): Entry => {
    const profile = profiles.find((p) => p.id === id);
    const member = members.find((m) => m.id === id);
    const role = staff.find((s) => s.id === id) ?? null;
    // المشرف المساعد يدخل دون قبول منفصل، والمشرف الكامل لا تقيده الحالة.
    const status: EntryStatus = id === adminId ? 'active' : member?.status === 'suspended' ? 'suspended' : member?.status === 'active' || !approval || role ? 'active' : member ? 'pending' : 'outside';
    return { id, name: profile?.name ?? member?.name ?? '', photoURL: profile?.photoURL ?? '', email: member?.email ?? '', status, staff: role, recorded: Boolean(member), at: member?.at ?? 0 };
  }).sort((a, b) => rank[a.status] - rank[b.status] || a.name.localeCompare(b.name, 'ar'));
}

/** المستندات التي تُقبل بها دفعة من الأعضاء، مقسمة حتى لا تتجاوز حد الدفعة الواحدة. */
export function chunks<T>(list: T[], size = 400): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
}
