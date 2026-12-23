import { Pause, Play, Save, SlidersHorizontal } from '../../ui/brandIcons';
import { Timer } from 'lucide-react';
import { useState } from 'react';
import { clock, limits, type Phase, type PomodoroSettings } from '../../lib/pomodoro';
import { Dialog, Field, Form, Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { phaseKeys, usePomodoro, useRemaining } from './pomodoro';

function TimerSettings({ onClose }: { onClose(): void }) {
  const { t } = usePrefs();
  const { settings, configure } = usePomodoro();
  const [draft, setDraft] = useState<PomodoroSettings>(settings);
  const number = (key: keyof typeof limits, label: Parameters<typeof t>[0]) => (
    <Field label={t(label)}>
      <input type="number" inputMode="numeric" required min={limits[key][0]} max={limits[key][1]} value={draft[key] || ''}
        onChange={(e) => setDraft({ ...draft, [key]: Number(e.target.value) })} />
    </Field>
  );
  return (
    <Dialog title={t('timerSettings')} onClose={onClose}>
      <Form submitLabel={t('save')} onSubmit={async () => { configure(draft); onClose(); }}>
        <div className="two">
          {number('focus', 'focusMinutes')}
          {number('short', 'shortMinutes')}
          {number('long', 'longMinutes')}
          {number('every', 'longEvery')}
        </div>
        <label className="check"><input type="checkbox" checked={draft.auto} onChange={(e) => setDraft({ ...draft, auto: e.target.checked })} />{t('autoStart')}</label>
        <label className="check"><input type="checkbox" checked={draft.sound} onChange={(e) => setDraft({ ...draft, sound: e.target.checked })} />{t('timerSound')}</label>
      </Form>
    </Dialog>
  );
}

/** بطاقة المؤقت (صفحة 16): مراحل، رقم كبير، شريط تقدم، وأزرار التحكم على سطح الهوية الداكن. */
export default function TimerCard() {
  const { t } = usePrefs();
  const pomodoro = usePomodoro();
  const { timer, settings } = pomodoro;
  const left = useRemaining();
  const subjects = useSubjects();
  const [editing, setEditing] = useState(false);
  const running = timer.endsAt !== null;
  const started = timer.startedAt !== null;
  const done = timer.length ? 1 - left / timer.length : 0;
  const round = (timer.rounds % settings.every) + (timer.phase === 'focus' ? 1 : 0) || settings.every;
  return (
    <section className="panel timer-card" aria-label={t('focusTimer')}>
      <div className="panel-head"><h3><Timer size={20} aria-hidden />{t('focusTimer')}</h3></div>
      <div className="st-phases" role="group" aria-label={t('timerPhase')}>
        {(['focus', 'short', 'long'] as Phase[]).map((p) => (
          <button key={p} type="button" aria-pressed={timer.phase === p} disabled={started && timer.phase !== p} onClick={() => timer.phase !== p && pomodoro.select(p)}>
            {t(p === 'short' ? 'dStBreak' : phaseKeys[p])} <bdi>{settings[p]}</bdi>
          </button>
        ))}
      </div>
      <div className="st-timer">
      <p className="st-clock" role="timer" aria-label={t('timeLeft')} dir="ltr"><bdi>{clock(left)}</bdi></p>
      <p className="st-sub">{t('dStSession')} <bdi>{round}</bdi> {t('dStOf')} <bdi>{settings.every}</bdi> · <span dir="auto">{timer.goal || subjects.nameOf(timer.subjectId)}</span></p>
      <p className="sr" role="status">{t(running ? 'timerRunning' : started ? 'timerPaused' : 'timerReady')}</p>
      <span className="st-bar" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, Math.max(0, done * 100))}%` }} /></span>
      </div>
      <div className="st-actions">
        <button type="button" className="btn primary st-main" onClick={running ? pomodoro.pause : pomodoro.start}>
          {running ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
          {t(running ? 'pauseTimer' : started ? 'resumeTimer' : 'startTimer')}
        </button>
        {started && <button type="button" className="btn st-ghost" onClick={pomodoro.reset}>{t('dStReset')}</button>}
        <button type="button" className="btn st-ghost" onClick={pomodoro.skip}>{t('dStSkip')}</button>
        {started && timer.phase === 'focus' && <button type="button" className="btn st-ghost" onClick={pomodoro.finish}><Save size={18} aria-hidden />{t('finishSave')}</button>}
      </div>
      <div className="st-fields">
        <Select aria-label={t('subject')} value={timer.subjectId} onChange={(e) => pomodoro.describe(e.target.value, timer.goal)}>
          <option value="">{t('general')}</option>
          {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </Select>
        <input aria-label={t('sessionGoal')} placeholder={t('goalPlaceholder')} maxLength={200} value={timer.goal} onChange={(e) => pomodoro.describe(timer.subjectId, e.target.value)} />
        <button type="button" className="icon-btn st-set" aria-label={t('timerSettings')} title={t('timerSettings')} onClick={() => setEditing(true)}><SlidersHorizontal size={20} aria-hidden /></button>
      </div>
      {editing && <TimerSettings onClose={() => setEditing(false)} />}
    </section>
  );
}
