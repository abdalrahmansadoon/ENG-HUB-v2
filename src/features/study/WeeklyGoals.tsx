import { Target } from '../../ui/brandIcons';
import { useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import type { StudySession } from '../../data/types';
import { today } from '../../lib/dates';
import { hoursOf, normalizeGoals, weekProgress } from '../../lib/goals';
import { useFeedback } from '../../ui/feedback';
import { Dialog, Empty, Field, Form, Meter } from '../../ui/kit';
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
  return (
    <section className="group">
      <div className="group-head">
        <h2>{t('weekGoals')}</h2>
        <button type="button" className="text-btn" onClick={() => setEdit(true)}><Target size={18} aria-hidden />{t(rows.length ? 'editGoals' : 'setGoals')}</button>
      </div>
      {rows.length ? (
        <ul className="card">{rows.map((r) => (
          <li key={r.subjectId} className={`row tone-${subjects.tone(r.subjectId)}`}>
            <div className="row-main">
              <strong dir="auto">{subjects.nameOf(r.subjectId)}</strong>
              <Meter value={r.done} total={r.goal} label={subjects.nameOf(r.subjectId)} />
              <span className="muted"><bdi>{hoursOf(r.done)}</bdi> / <bdi>{hoursOf(r.goal)}</bdi></span>
            </div>
            <bdi className="tag day-tag">{r.percent}%</bdi>
          </li>
        ))}</ul>
      ) : <Empty title={t('noGoalsYet')}><span>{t('weekGoalsHint')}</span></Empty>}
      {edit && <GoalsForm current={goals} onClose={() => setEdit(false)} />}
    </section>
  );
}
