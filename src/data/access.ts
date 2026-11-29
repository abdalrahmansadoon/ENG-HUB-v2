import { useEffect, useState } from 'react';
import { useDoc } from './context';
import type { AccessSettings, Member, Staff } from './types';

/** أقصى انتظار لمعرفة حالة العضو على اتصال بطيء. القواعد على الخادم هي الحامية، لا هذه الشاشة. */
const PATIENCE = 6000;

/** حالة العضو وصلاحياته، تُقرأ حين تكون القواعد المنشورة تدعمها. */
export function useAccess(uid: string, rules6: boolean, rules6Old: boolean) {
  const settings = useDoc<AccessSettings>(rules6 ? 'settings/access' : null);
  const member = useDoc<Member>(rules6 ? `members/${uid}` : null);
  const staff = useDoc<Staff>(rules6 ? `staff/${uid}` : null);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setLate(true), PATIENCE);
    return () => clearTimeout(id);
  }, []);
  const loading = rules6 ? settings.loading || member.loading || staff.loading : !rules6Old;
  return {
    ready: !loading || late || !navigator.onLine,
    approval: settings.data?.approval === true,
    member: member.data,
    staff: staff.data,
  };
}
