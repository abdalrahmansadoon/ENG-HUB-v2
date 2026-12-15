import { useState } from 'react';
import { NIcon } from '../../ui/brandIcons';
import { useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import { today } from '../../lib/dates';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';

/** إضافة مهمة خاصة بسطر واحد: العنوان وموعد اختياري (اليوم إن تُرك فارغاً). */
export default function QuickTask() {
  const { t } = usePrefs();
  const { user } = useSession();
  const store = useStore();
  const { run } = useFeedback();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    const ok = await run(() => store.set(`users/${user.uid}/tasks/${store.newId()}`, {
      title: value.slice(0, 140), details: '', subjectId: '', priority: 'normal', criteria: '', links: [], itemId: '', quizId: '',
      dueDate: due || today(), startDate: '', createdAt: NOW,
    }), 'saved');
    if (ok) { setTitle(''); setDue(''); }
    setBusy(false);
  };
  return (
    <form className="b-quick" onSubmit={add}>
      <h2>{t('bQuickTitle')}</h2>
      <input required maxLength={140} aria-label={t('bQuickTitle')} placeholder={t('bQuickHint')} value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="b-quick-row">
        <button className="btn primary" disabled={!title.trim() || busy} aria-busy={busy}>{t('bAddShort')}</button>
        <label className="b-date">{!due && <span className="b-date-ph" aria-hidden>{t('bPickDue')}</span>}<input type="date" aria-label={t('bPickDue')} value={due} min={today()} onChange={(e) => setDue(e.target.value)} /><NIcon name="calendar" size={20} aria-hidden /></label>
      </div>
    </form>
  );
}
