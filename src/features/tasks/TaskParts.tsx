import { CircleCheck, ListChecks, Upload, type LucideIcon } from '../../ui/brandIcons';
import { useEffect, useState } from 'react';
import type { Profile, Task, TaskResponse } from '../../data/types';
import { usePrefs } from '../../ui/prefs';
import { Avatar } from '../../ui/kit';
import { memberTone } from '../../ui/tone';
import { statusKeys } from './tags';
import type { ViewStatus } from '../../lib/tasks';

const pad = (n: number) => String(n).padStart(2, '0');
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

/** عدّاد الموعد: ساعات ودقائق وثوانٍ حتى نهاية يوم التسليم، وشريط ما مضى من عمر المهمة. */
export function Deadline({ task }: { task: Task }) {
  const { t } = usePrefs();
  const now = useNow();
  const end = dueEnd(task);
  const ms = end - now;
  const over = ms < 0;
  const abs = Math.abs(ms);
  const days = Math.floor(abs / 86_400_000);
  const clock = `${pad(Math.floor((abs % 86_400_000) / 3_600_000))}:${pad(Math.floor((abs % 3_600_000) / 60_000))}:${pad(Math.floor((abs % 60_000) / 1000))}`;
  const from = task.createdAt > 0 && task.createdAt < end ? task.createdAt : end - 7 * 86_400_000;
  const spent = Math.min(1, Math.max(0, (now - from) / (end - from)));
  return (
    <section className={over ? 'b-deadline pattern-dark is-over' : 'b-deadline pattern-dark'} aria-label={t('bDeadline')}>
      <span className="b-week-label">{t('bDeadline')}</span>
      <p className="b-clock" dir="ltr" role="timer">{clock}</p>
      {days > 0 && <p className="b-clock-days"><bdi>{days}</bdi> {t('bDays')}</p>}
      <p className="b-clock-note">{over ? t('bOverNote') : t('bClockNote')}</p>
      <div className="b-bar-track"><i style={{ inlineSize: `${spent * 100}%` }} /></div>
    </section>
  );
}

/** مراحل المهمة كما تراها: الإسناد، التسليم أو الإنجاز، ثم المراجعة. */
export function StageList({ task, mine, view, since }: { task: Task; mine?: TaskResponse; view: ViewStatus; since: string }) {
  const { t } = usePrefs();
  const handed = Boolean(mine?.version) || mine?.status === 'submitted' || mine?.status === 'review' || mine?.status === 'rejected' || (mine?.status === 'done' && Boolean(mine.reviewedAt));
  const reviewed = Boolean(mine?.reviewedAt);
  const rows: { Icon: LucideIcon; title: string; note: string; done: boolean }[] = [{ Icon: CircleCheck, title: t('bStAssigned'), note: since, done: true }];
  if (task.review) {
    rows.push({ Icon: Upload, title: t('bStHand'), note: handed ? t('bStHanded') : t('bStHandWait'), done: handed });
    rows.push({ Icon: ListChecks, title: t('bStReview'), note: reviewed ? t(statusKeys[view]) : t('bStReviewNote'), done: reviewed });
  } else rows.push({ Icon: ListChecks, title: t('bStYours'), note: t(statusKeys[view]), done: mine?.status === 'done' });
  return (
    <ul className="b-stages">
      {rows.map((r) => <li key={r.title} className={r.done ? 'is-done' : ''}>
        <span className="b-stage-ico"><r.Icon size={20} aria-hidden /></span>
        <b>{r.title}</b><small>{r.note}</small>
      </li>)}
    </ul>
  );
}

/** كم زميلاً سلّم أو أنجز من المكلفين، بحروف أوائل أسمائهم. */
export function Peers({ members, responses }: { members: (Profile & { id: string })[]; responses: TaskResponse[] }) {
  const { t } = usePrefs();
  const finished = members.filter((m) => { const s = responses.find((r) => r.id === m.id)?.status; return s === 'done' || s === 'submitted' || s === 'review'; });
  const pct = members.length ? (finished.length / members.length) * 100 : 0;
  return (
    <section className="b-card b-peers">
      <h2>{t('bPeers')}</h2>
      <div className="b-peers-row">
        <span className="b-faces">{finished.slice(0, 4).map((m) => <Avatar key={m.id} name={m.name} url={m.photoURL} size="small" tone={memberTone(m.id)} />)}</span>
        <span>{t('bPeersCount').replace('{a}', String(finished.length)).replace('{b}', String(members.length))}</span>
      </div>
      <div className="b-bar-track" role="meter" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={finished.length} aria-label={t('bPeers')}><i style={{ inlineSize: `${pct}%` }} /></div>
    </section>
  );
}
