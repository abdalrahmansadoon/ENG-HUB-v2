import { useCollection, useSession } from '../../data/context';
import type { Member } from '../../data/types';

/** عدد طلبات الانضمام المنتظرة، لمن يحق له الرد عليها. */
export function useJoinRequests() {
  const { can, rules6 } = useSession();
  return useCollection<Member>(rules6 && can('members') ? 'members' : null, { where: ['status', '==', 'pending'] }).data.length;
}
