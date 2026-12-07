import { useMemo } from 'react';
import { useCollection, useSession } from '../../data/context';
import type { Item } from '../../data/types';
import { platformSummary } from '../../lib/aiContext';
import { today } from '../../lib/dates';
import { bucketOf } from '../../lib/tasks';
import { useResponses } from '../tasks/responses';
import { useTasks } from '../tasks/useTasks';
import { useSubjects } from '../useSubjects';

/** ملخص المنصة كما يراها الطالب الآن، يُرسل مع كل سؤال ليعرف المساعد موادك ومهامك ومحاضراتك. */
export function usePlatformContext(): string {
  const { user } = useSession();
  const subjects = useSubjects();
  const tasks = useTasks();
  const { byTask } = useResponses();
  const items = useCollection<Item>('items');
  return useMemo(() => {
    const now = today();
    const open = tasks.data
      .filter((x) => !x.cancelled && ['late', 'today', 'next'].includes(bucketOf(x, byTask[x.id]?.find((r) => r.id === user.uid)?.status, now)))
      .map((x) => ({ title: x.title, subject: subjects.nameOf(x.subjectId), due: x.dueDate, late: x.dueDate < now }));
    const lectures = subjects.data.map((s) => ({
      subject: subjects.label(s),
      titles: items.data.filter((i) => i.subjectId === s.id && i.category === 'lectures').sort((a, b) => (a.number ?? 0) - (b.number ?? 0) || a.createdAt - b.createdAt).map((i) => i.title),
    }));
    return platformSummary({ subjects: subjects.data.map(subjects.label), open, lectures });
    // nameOf/label تتغير كل رسم؛ البيانات هي المفتاح.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjects.data, tasks.data, byTask, items.data, user.uid]);
}
