import { useSession, useStore } from '../../data/context';
import { useLog } from '../../data/log';
import { NOW, type Data } from '../../data/store';
import { chunks, type Entry } from '../../lib/members';

export function useMemberActions() {
  const store = useStore();
  const { user } = useSession();
  const log = useLog();
  const record = (entry: Entry, status: 'active' | 'suspended'): Data =>
    ({ status, name: entry.name.slice(0, 60) || '-', email: entry.email, at: NOW, by: user.uid });
  return {
    record,
    async setStatus(entry: Entry, status: 'active' | 'suspended') {
      await store.set(`members/${entry.id}`, record(entry, status));
      log(status === 'active' ? 'member.activate' : 'member.suspend', entry.name);
    },
    /** رفض الطلب: يُحذف فيستطيع صاحبه إرساله من جديد. */
    async reject(entry: Entry) {
      await store.remove(`members/${entry.id}`);
      log('member.remove', entry.name);
    },
    /** تفعيل الموافقة. admit: الأعضاء الذين يُقبلون قبل التفعيل حتى لا ينقطع دخولهم. */
    async setApproval(on: boolean, admit: Entry[] = []) {
      for (const part of chunks(admit)) await store.setMany(part.map((e) => [`members/${e.id}`, record(e, 'active')]));
      await store.set('settings/access', { approval: on, at: NOW, by: user.uid });
      log(on ? 'access.on' : 'access.off', admit.length ? String(admit.length) : '');
    },
  };
}
