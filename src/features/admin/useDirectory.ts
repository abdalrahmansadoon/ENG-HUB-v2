import { useMemo } from 'react';
import { useCollection, useDoc, useSession } from '../../data/context';
import type { AccessSettings, Member, Profile, Staff } from '../../data/types';
import { directoryOf } from '../../lib/members';

/** دليل الأعضاء للإدارة: الملفات الشخصية مع حالة كل عضو وصلاحياته. */
export function useDirectory() {
  const { user, isAdmin } = useSession();
  const profiles = useCollection<Profile>('profiles');
  const members = useCollection<Member>('members');
  const staff = useCollection<Staff>('staff');
  const settings = useDoc<AccessSettings>('settings/access');
  const approval = settings.data?.approval === true;
  const entries = useMemo(
    () => directoryOf({ profiles: profiles.data, members: members.data, staff: staff.data, approval, adminId: isAdmin ? user.uid : '' }),
    [profiles.data, members.data, staff.data, approval, isAdmin, user.uid],
  );
  return {
    entries, approval,
    waiting: entries.filter((x) => x.status === 'pending').length,
    loading: profiles.loading || members.loading || staff.loading || settings.loading,
    error: profiles.error ?? members.error ?? staff.error ?? settings.error,
  };
}
export type Directory = ReturnType<typeof useDirectory>;
