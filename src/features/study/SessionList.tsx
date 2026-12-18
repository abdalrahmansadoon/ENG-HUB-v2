import { NIcon } from '../../ui/brandIcons';
import type { StudySession } from '../../data/types';
import { formatClock } from '../../lib/dates';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { statusKeys } from './SessionForm';

/** نهاية الجلسة من بدايتها ومدتها، بصيغة HH:mm. */
const endOf = (start: string, minutes: number) => {
  const [h, m] = start.split(':').map(Number);
  const total = (h * 60 + m + minutes) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** صفوف الجلسات: أيقونة، العنوان والوقت، والحالة. */
export default function SessionList({ sessions, onOpen }: { sessions: StudySession[]; onOpen(s: StudySession): void }) {
  const { t, lang } = usePrefs();
  const subjects = useSubjects();
  return (
    <ul className="st-sessions">
      {sessions.map((s) => {
        const minutes = s.status === 'done' ? s.actual : s.planned;
        return (
          <li key={s.id}>
            <button type="button" className="st-session" onClick={() => onOpen(s)}>
              <span className={`st-tile tone-${subjects.tone(s.subjectId)}`} aria-hidden="true"><NIcon name={s.status === 'skipped' ? 'skip-forward' : 'clock'} size={22} /></span>
              <span className="st-session-main">
                <strong dir="auto">{s.goal ? (s.subjectId ? `${subjects.nameOf(s.subjectId)} · ${s.goal}` : s.goal) : subjects.nameOf(s.subjectId)}</strong>
                <span>{s.start ? <bdi dir="ltr">{formatClock(s.start, lang)} – {formatClock(endOf(s.start, minutes), lang)}</bdi> : <><bdi>{minutes}</bdi> {t('minutes')}</>}</span>
              </span>
              <span className={`tag st-tag ${s.status}`}>{t(statusKeys[s.status])}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
