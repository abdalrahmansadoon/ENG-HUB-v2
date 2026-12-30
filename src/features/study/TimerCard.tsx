import { NIcon, Pause, Play, Save, SlidersHorizontal } from '../../ui/brandIcons';
import { useState } from 'react';
import type { Key } from '../../lib/i18n';
import { clock, limits, type Phase, type PomodoroSettings } from '../../lib/pomodoro';
import { Dialog, Field, Form, Select } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { useSubjects } from '../useSubjects';
import { usePomodoro, useRemaining } from './pomodoro';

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

/** «دقيقة» أو «دقائق» حسب العدد */
export const minWord = (n: number, t: (k: Key) => string) => t(n >= 3 && n <= 10 ? 'g2Min3' : 'g2Min1');

/** بطاقة مؤقت بومودورو (صفحة 24): مراحل، حلقة تقدم ورقم كبير على لوح داكن، ثم أزرار التحكم. */
export default function TimerCard() {
  const { t } = usePrefs();
  const pomodoro = usePomodoro();
  const { timer, settings } = pomodoro;
  const left = useRemaining();
  const subjects = useSubjects();
  const [editing, setEditing] = useState(false);
  const [opts, setOpts] = useState(false); // خيارات الجلسة مطويّة كما في التصميم
  const running = timer.endsAt !== null;
  const started = timer.startedAt !== null;
  const done = timer.length ? Math.min(1, Math.max(0, 1 - left / timer.length)) : 0;
  const round = (timer.rounds % settings.every) + (timer.phase === 'focus' ? 1 : 0) || settings.every;
  const R = 84, C = 2 * Math.PI * R;
  return (
    <section className="card g2-timer" aria-label={t('focusTimer')}>
      <div className="card-head"><h2><NIcon name="timer" size={20} className="ico" aria-hidden />{t('g2Pomodoro')}</h2>
        <button type="button" className={`g2-icobtn${opts ? ' is-on' : ''}`} aria-expanded={opts} aria-label={t('timerSettings')} title={t('timerSettings')} onClick={() => setOpts(!opts)}><SlidersHorizontal size={18} aria-hidden /></button>
      </div>
      <div className="tabs g2-phases" role="group" aria-label={t('timerPhase')}>
        {(['focus', 'short', 'long'] as Phase[]).map((p) => (
          <button key={p} type="button" aria-pressed={timer.phase === p} className={timer.phase === p ? 'is-active' : ''} disabled={started && timer.phase !== p} onClick={() => timer.phase !== p && pomodoro.select(p)}>
            {t(p === 'focus' ? 'phFocus' : 'dStBreak')} <bdi>{settings[p]}</bdi> {minWord(settings[p], t)}
          </button>
        ))}
      </div>
      <div className="g2-panel">
        <div className="g2-ring">
          <svg viewBox="0 0 180 180" aria-hidden="true"><circle cx="90" cy="90" r={R} className="bg" /><circle cx="90" cy="90" r={R} className="fg" strokeDasharray={`${(1 - done) * C} ${C}`} transform="rotate(-90 90 90)" /></svg>
          <div className="g2-ring-txt">
            <p className="g2-time" role="timer" aria-label={t('timeLeft')} dir="ltr"><bdi>{clock(left)}</bdi></p>
            <p className="g2-time-l" dir="auto">{timer.phase === 'focus' ? t('g2FocusTime') : t('g2BreakTime')}</p>
          </div>
        </div>
      </div>
      <p className="sr" role="status">{t(running ? 'timerRunning' : started ? 'timerPaused' : 'timerReady')}</p>
      <div className="g2-tactions">
        <button type="button" className="btn primary" onClick={running ? pomodoro.pause : pomodoro.start}>
          {running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
          {t(running ? 'pauseTimer' : started ? 'resumeTimer' : 'g2StartSession')}
        </button>
        {started && <button type="button" className="btn" onClick={pomodoro.reset}>{t('g2Reset')}</button>}
        {started && timer.phase === 'focus' && <button type="button" className="btn" onClick={pomodoro.finish}><Save size={18} aria-hidden />{t('finishSave')}</button>}
      </div>
      {opts && <div className="g2-opts">
      <p className="g2-round">{t('dStSession')} <bdi>{round}</bdi> {t('dStOf')} <bdi>{settings.every}</bdi>{(timer.goal || timer.subjectId) && <> · <span dir="auto">{timer.goal || subjects.nameOf(timer.subjectId)}</span></>}</p>
      <div className="g2-tfields">
        <Select aria-label={t('subject')} value={timer.subjectId} onChange={(e) => pomodoro.describe(e.target.value, timer.goal)}>
          <option value="">{t('general')}</option>
          {subjects.data.map((s) => <option key={s.id} value={s.id}>{subjects.label(s)}</option>)}
        </Select>
        <input aria-label={t('sessionGoal')} placeholder={t('goalPlaceholder')} maxLength={200} value={timer.goal} onChange={(e) => pomodoro.describe(timer.subjectId, e.target.value)} />
        <div className="g2-tactions g2-topts">
          <button type="button" className="btn small" onClick={pomodoro.skip}>{t('dStSkip')}</button>
          <button type="button" className="btn small" onClick={() => setEditing(true)}><SlidersHorizontal size={16} aria-hidden />{t('timerSettings')}</button>
        </div>
      </div>
      </div>}
      {editing && <TimerSettings onClose={() => setEditing(false)} />}
    </section>
  );
}
