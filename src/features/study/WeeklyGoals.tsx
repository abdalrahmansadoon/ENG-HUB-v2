import { NIcon } from '../../ui/brandIcons';
import { Link } from 'react-router-dom';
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

/** خطة الأسبوع: هدف المذاكرة الأسبوعي لكل مادة وتقدمه؛ يحتاج r12. compact في صفحة اليوم. */
export default function WeeklyGoals({ sessions, compact }: { sessions: StudySession[]; compact?: boolean }) {
  const { t } = usePrefs();
  const { user, rules12 } = useSession();
  const subjects = useSubjects();
  const doc = useDoc<{ id: string; minutes?: unknown }>(rules12 ? `users/${user.uid}/settings/goals` : null);
  const [edit, setEdit] = useState(false);
  if (!rules12) return null;
  const goals = normalizeGoals(doc.data?.minutes);
  const rows = weekProgress(sessions, goals, today());
  return (
    <section className="card g2-goals">
      <div className="card-head"><h2><NIcon name="clipboard-check" size={20} className="ico" aria-hidden />{t('g2WeekPlan')}</h2>
        {compact && <Link to="/study?tab=plan" className="text-btn">{t('g2ViewPlan')}</Link>}</div>
      {rows.length ? (
        <ul className="g2-grows">{rows.map((r) => (
          <li key={r.subjectId}>
            <p className="g2-gtitle" dir="auto">{subjects.nameOf(r.subjectId)} · <bdi>{hoursOf(r.goal)}</bdi> {t('dStHour')}</p>
            <p className="g2-gmeta"><span>{t('g2GoalDone')}</span><bdi>{r.percent}%</bdi></p>
            <div className="progress" role="progressbar" aria-label={subjects.nameOf(r.subjectId)} aria-valuemin={0} aria-valuemax={r.goal} aria-valuenow={Math.min(r.done, r.goal)}><i style={{ inlineSize: `${r.percent}%` }} /></div>
          </li>
        ))}</ul>
      ) : <Empty title={t('noGoalsYet')}><span>{t('weekGoalsHint')}</span></Empty>}
      <button type="button" className="text-btn g2-edit" onClick={() => setEdit(true)}><NIcon name="edit" size={16} aria-hidden />{t(rows.length ? 'g2EditGoal' : 'setGoals')}</button>
      {edit && <GoalsForm current={goals} onClose={() => setEdit(false)} />}
    </section>
  );
}
