import { CircleCheck, Clock, Languages, Lock, LogOut, RefreshCw, Send, ShieldOff, UserPlus } from '../ui/brandIcons';
import { useEffect, useState } from 'react';
import { useBackend } from '../data/context';
import { NOW, type AuthUser } from '../data/store';
import type { Gate } from '../lib/perms';
import { forgetPush } from '../lib/push';
import { useFeedback } from '../ui/feedback';
import Logo from '../ui/Logo';
import { usePrefs } from '../ui/prefs';

const content = {
  join: { Icon: UserPlus, title: 'joinTitle', text: 'joinText', tag: 'bGateNew', tone: 'is-blue', step: 1 },
  pending: { Icon: Clock, title: 'pendingTitle', text: 'pendingText', tag: 'bGateWait', tone: 'is-amber', step: 2 },
  suspended: { Icon: ShieldOff, title: 'suspendedTitle', text: 'suspendedText', tag: 'bGateStopped', tone: 'is-red', step: 0 },
} as const;

/** ما يراه من لم يُقبل بعد أو أُوقف حسابه. يتغير تلقائياً حين يقرر المشرف. */
export default function JoinPage({ state, user, name }: { state: Exclude<Gate, 'ok'>; user: AuthUser; name: string }) {
  const { store, auth, demo } = useBackend();
  const { t, lang, setLang } = usePrefs();
  const { run } = useFeedback();
  const [busy, setBusy] = useState(false);
  const { Icon, title, text, tag, tone, step } = content[state];
  // من لا يدخل المحتوى لا تصله إشعاراته.
  useEffect(() => forgetPush(), []);
  const send = async () => {
    setBusy(true);
    await run(() => store.set(`members/${user.uid}`, { status: 'pending', name, email: user.email.slice(0, 200), at: NOW, by: user.uid }), 'requestSent');
    setBusy(false);
  };
  const steps = [
    { Icon: CircleCheck, title: 'bStepSent', note: <><bdi>{name}</bdi> · <bdi dir="ltr">{user.email}</bdi></> },
    { Icon: Clock, title: 'bStepReview', note: t('bStepReviewNote') },
    { Icon: Lock, title: 'bStepEnter', note: t('bStepEnterNote') },
  ] as const;
  return (
    <main className="gate b-gate">
      <div className="b-gate-in">
        <span className="b-logo b-gate-logo"><span className="wm" dir="ltr">Enghub</span><Logo size={40} /></span>
        <section className="gate-card b-gate-card">
          <header className="b-gate-head" role="status">
            <span className="b-gate-art"><Icon size={34} aria-hidden /></span>
            <div>
              <span className={`b-pill ${tone}`}>{t(tag)}</span>
              <h1>{t(title)}</h1>
              <p>{t(text)}</p>
            </div>
          </header>
          {state !== 'suspended' && (
            <ol className="b-steps">
              {steps.map((s, i) => {
                const n = i + 1;
                const cls = n < step || (state === 'pending' && n === 1) ? 'is-done' : n === step ? 'is-now' : '';
                return <li key={s.title} className={cls} aria-current={n === step ? 'step' : undefined}>
                  <span className="b-step-ico"><s.Icon size={18} aria-hidden /></span>
                  <b>{t(s.title)}</b>
                  <small>{n === 1 && state === 'join' ? t('bStepSendNote') : s.note}</small>
                </li>;
              })}
            </ol>
          )}
          {state === 'suspended' && <p className="muted b-gate-who"><bdi>{name}</bdi> · <bdi dir="ltr">{user.email}</bdi></p>}
          <div className="b-gate-actions">
            {state === 'join' && <button type="button" className="btn primary" disabled={busy || !user.email} aria-busy={busy} onClick={send}><Send size={18} className="flip" aria-hidden />{t('sendRequest')}</button>}
            {state === 'pending' && <button type="button" className="btn primary" onClick={() => location.reload()}><RefreshCw size={18} aria-hidden />{t('bRefresh')}</button>}
            {demo && <button type="button" className="btn" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>}
            <button type="button" className="btn" onClick={() => run(() => auth.signOut())}><LogOut size={18} className="flip" aria-hidden />{t('signOut')}</button>
            <button type="button" className="btn" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages size={18} aria-hidden />{lang === 'ar' ? 'English' : 'العربية'}</button>
            <span className="b-gate-hint">{t('bWrongAccount')}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
