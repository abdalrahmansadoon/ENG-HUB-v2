import { useEffect, useState } from 'react';
import type { Task } from '../../data/types';
import { usePrefs } from '../../ui/prefs';

/** نهاية يوم الموعد بالتوقيت المحلي. */
export const dueEnd = (task: Pick<Task, 'dueDate'>) => { const [y, m, d] = task.dueDate.split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 59).getTime(); };

/** الوقت الآن، يتجدد كل ثانية ما دامت الصفحة مفتوحة. */
export function useNow(live = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [live]);
  return now;
}

/** "يتبقى 9 ساعات" أو "يتبقى 3 أيام" أو "انتهى الموعد". */
export function useLeft(task: Task, now: number) {
  const { t } = usePrefs();
  const ms = dueEnd(task) - now;
  if (ms < 0) return { text: t('bOver'), over: true, soon: false };
  const hours = Math.ceil(ms / 3_600_000);
  return hours > 47 ? { text: t('bLeftDays').replace('{n}', String(Math.ceil(hours / 24))), over: false, soon: false }
    : { text: t('bLeftHours').replace('{n}', String(hours)), over: false, soon: hours <= 24 };
}

