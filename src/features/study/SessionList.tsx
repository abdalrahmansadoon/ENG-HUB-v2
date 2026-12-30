import { NIcon } from '../../ui/brandIcons';
import type { StudySession } from '../../data/types';
import { formatClock } from '../../lib/dates';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { statusKeys } from './SessionForm';
import { minWord } from './TimerCard';

/** نهاية الجلسة من بدايتها ومدتها، بصيغة HH:mm. */
const endOf = (start: string, minutes: number) => {
  const [h, m] = start.split(':').map(Number);
  const total = (h * 60 + m + minutes) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** صفوف الجلسات: أيقونة الحالة، العنوان والحالة أو الوقت، ووسم المدة. */
export default function SessionList({ sessions, onOpen }: { sessions: StudySession[]; onOpen(s: StudySession): void }) {
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  return (
    <ul className="list g2-sessions">
      {sessions.map((s) => {
        const minutes = s.status === 'done' ? s.actual : s.planned;
        const when = s.start ? `${formatClock(s.start, lang)} – ${formatClock(endOf(s.start, minutes), lang)}` : '';
        return (
          <li key={s.id}>
            <button type="button" className="row g2-session" onClick={() => onOpen(s)}>
              <span className={`tile${s.status === 'done' ? '' : s.status === 'skipped' ? ' amber' : ' cyan'}`} aria-hidden="true"><NIcon name={s.status === 'skipped' ? 'skip-forward' : s.status === 'done' ? 'check' : 'clock'} size={20} /></span>
              <span className="row-main">
                <span className="row-title" dir="auto">{s.goal ? (s.subjectId ? `${subjects.nameOf(s.subjectId)} · ${s.goal}` : s.goal) : subjects.nameOf(s.subjectId)}</span>
                <span className="row-sub">{t(statusKeys[s.status])}{when && <> · <bdi dir="ltr">{when}</bdi></>}</span>
              </span>
              <span className={`tag ${s.status === 'done' ? 'green' : s.status === 'skipped' ? 'amber' : 'cyan'}`}><bdi>{minutes}</bdi> {minWord(minutes, t)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
