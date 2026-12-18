import { Target } from '../../ui/brandIcons';
import { useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import type { StudySession } from '../../data/types';
import { today } from '../../lib/dates';
import { hoursOf, normalizeGoals, weekProgress } from '../../lib/goals';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Empty, Field, Form } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';

function GoalsForm({ current, onClose }: { current: Record<string, number>; onClose(): void }) {
  const { t } = usePrefs();
  const { user } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const subjects = useSubjects();
  // الإدخال بالساعات ويُحفظ دقائق
  const [hours, setHours] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(current).map(([id, m]) => [id, String(m / 60)])));
  return (
    <Dialog title={t('weekGoals')} onClose={onClose}>
      <Form submitLabel={t('save')} onSubmit={async () => {
        const minutes = normalizeGoals(Object.fromEntries(Object.entries(hours).map(([id, h]) => [id, Number(h) * 60])));
        if (await run(() => store.set(`users/${user.uid}/settings/goals`, { minutes }), 'saved')) onClose();
      }}>
        <p className="muted">{t('weekGoalsHint')}</p>
        {subjects.data.map((s) => (
          <Field key={s.id} label={subjects.label(s)}>
            <input type="number" inputMode="decimal" min={0} max={100} step={0.5} placeholder="0" value={hours[s.id] ?? ''} onChange={(e) => setHours({ ...hours, [s.id]: e.target.value })} />
          </Field>
        ))}
      </Form>
    </Dialog>
  );
}

/** هدف المذاكرة الأسبوعي لكل مادة؛ يحتاج r12. */
export default function WeeklyGoals({ sessions }: { sessions: StudySession[] }) {
  const { t } = usePrefs();
  const { user, rules12 } = useSession();
  const subjects = useSubjects();
  const doc = useDoc<{ id: string; minutes?: unknown }>(rules12 ? `users/${user.uid}/settings/goals` : null);
  const [edit, setEdit] = useState(false);
  if (!rules12) return null;
  const goals = normalizeGoals(doc.data?.minutes);
  const rows = weekProgress(sessions, goals, today());
  const reached = rows.filter((r) => r.done >= r.goal).length;
  return (
    <section className="st-card st-goals">
      <header>
        <h2>{t('dStWeekGoals')}</h2>
        {rows.length > 0 && <span className="tag st-count"><bdi>{reached}</bdi> {t('dStOf')} <bdi>{rows.length}</bdi></span>}
      </header>
      {rows.length ? (
        <ul>{rows.map((r) => (
          <li key={r.subjectId} className={`tone-${subjects.tone(r.subjectId)}`}>
            <p><span dir="auto">{subjects.nameOf(r.subjectId)} · <bdi>{hoursOf(r.goal)}</bdi> {t('dStHour')}</span><b><bdi>{hoursOf(r.done)}</bdi></b></p>
            <div className="st-meter" role="progressbar" aria-label={subjects.nameOf(r.subjectId)} aria-valuemin={0} aria-valuemax={r.goal} aria-valuenow={Math.min(r.done, r.goal)}><i style={{ inlineSize: `${r.percent}%` }} /></div>
          </li>
        ))}</ul>
      ) : <Empty title={t('noGoalsYet')}><span>{t('weekGoalsHint')}</span></Empty>}
      <button type="button" className="text-btn" onClick={() => setEdit(true)}><Target size={18} aria-hidden />{t(rows.length ? 'editGoals' : 'setGoals')}</button>
      {edit && <GoalsForm current={goals} onClose={() => setEdit(false)} />}
    </section>
  );
}
