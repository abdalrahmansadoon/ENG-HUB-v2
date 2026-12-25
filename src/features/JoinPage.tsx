import { Check, Clock, LogOut, RefreshCw, Send, ShieldOff, UserRound } from '../ui/brandIcons';
import { useEffect, useState } from 'react';
import type { Key } from '../lib/i18n';
import { useBackend } from '../data/context';
import { NOW, type AuthUser } from '../data/store';
import type { Gate } from '../lib/perms';
import { forgetPush } from '../lib/push';
import { useFeedback } from '../ui/feedback';
import { Avatar } from '../ui/kit';
import Logo from '../ui/Logo';
import { usePrefs } from '../ui/prefs';

/** ما يراه من لم يُقبل بعد أو أُوقف حسابه: حالة الطلب وبياناته. يتغير تلقائياً حين يقرر المشرف. */
export default function JoinPage({ state, user, name }: { state: Exclude<Gate, 'ok'>; user: AuthUser; name: string }) {
  const { store, auth, demo } = useBackend();
  const { t } = usePrefs();
  const { run } = useFeedback();
  const [busy, setBusy] = useState(false);
  // من لا يدخل المحتوى لا تصله إشعاراته.
  useEffect(() => forgetPush(), []);
  const send = async () => {
    setBusy(true);
    await run(() => store.set(`members/${user.uid}`, { status: 'pending', name, email: user.email.slice(0, 200), at: NOW, by: user.uid }), 'requestSent');
    setBusy(false);
  };
  const head = ({ join: { title: 'joinTitle', text: 'joinText', Icon: Clock, tone: 'amber' }, pending: { title: 'pendingTitle', text: 'pendingText', Icon: Clock, tone: 'cyan' }, suspended: { title: 'suspendedTitle', text: 'suspendedText', Icon: ShieldOff, tone: 'amber' } } satisfies Record<string, { title: Key; text: Key; Icon: typeof Clock; tone: string }>)[state];
  const sent = state !== 'join';
  const review = ({ join: { tag: 'gray', label: 'bGateWait', note: 'bStepReviewNote' }, pending: { tag: 'amber', label: 'g0InReview', note: 'g0ReviewWait' }, suspended: { tag: 'red', label: 'g0Stopped', note: 'g0AccStopped' } } satisfies Record<string, { tag: string; label: Key; note: Key }>)[state];

  return (
    <div className="a-gate">
      <header className="appbar"><div className="appbar-in">
        <span className="brand" dir="ltr"><span className="wm">Enghub</span><Logo size={28} /></span>
        <div className="appbar-end">
          <button type="button" className="icon-btn hide-m" aria-label={t('signOut')} title={t('signOut')} onClick={() => run(() => auth.signOut())}><LogOut size={18} className="flip" aria-hidden /></button>
          <span className="bar-sep" aria-hidden="true" />
          <span className="acct-btn"><Avatar name={name} /><bdi className="acct-name">{name}</bdi></span>
        </div>
      </div></header>
      <main className="content">
        <header className="page-head"><div>
          <p className="crumbs">{t('g0Account')} / {t('g0AccCrumb')}</p>
          <h1>{t('g0AccStatus')}</h1>
          <p className="sub">{t('g0AccSub')}</p>
        </div></header>
        <div className="a-gate-grid">
          <section className="card a-status" role="status">
            <div className="a-status-head">
              <span className={`tile ${head.tone}`}><head.Icon size={20} aria-hidden /></span>
              <div><h2>{t(head.title)}</h2><p>{t(head.text)}</p></div>
            </div>
            <ul className="list a-steps">
              <li className="row">
                <span className={`tile ${sent ? 'green' : 'amber'}`}>{sent ? <Check size={20} aria-hidden /> : <Send size={18} className="flip" aria-hidden />}</span>
                <span className="row-main"><strong className="row-title">{t('bStepSent')}</strong><span className="row-sub">{sent ? t('g0ReqReceived') : t('g0ReqNotSent')}</span></span>
                <span className={`tag ${sent ? 'green' : 'amber'}`}>{t(sent ? 'g0Done' : 'g0NotSent')}</span>
              </li>
              <li className="row">
                <span className={`tile ${state === 'suspended' ? 'red' : 'amber'}`}><Clock size={20} aria-hidden /></span>
                <span className="row-main"><strong className="row-title">{t('bStepReview')}</strong><span className="row-sub">{t(review.note)}</span></span>
                <span className={`tag ${review.tag}`}>{t(review.label)}</span>
              </li>
            </ul>
            <div className="a-actions">
              {state === 'join'
                ? <button type="button" className="btn primary" disabled={busy || !user.email} aria-busy={busy} onClick={send}><Send size={16} className="flip" aria-hidden />{t('g0Resend')}</button>
                : <button type="button" className="btn primary" onClick={() => location.reload()}><RefreshCw size={16} aria-hidden />{t('g0Refresh')}</button>}
              {demo && <button type="button" className="btn" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>}
              <button type="button" className="btn" onClick={() => run(() => auth.signOut())}><LogOut size={16} className="flip" aria-hidden />{t('signOut')}</button>
            </div>
            <p className="muted a-hint">{t('bWrongAccount')}</p>
          </section>
          <section className="card a-data">
            <div className="card-head"><h2><UserRound size={20} aria-hidden />{t('g0ReqData')}</h2></div>
            <dl className="kv">
              <div><dt>{t('g0Student')}</dt><dd><bdi>{name}</bdi></dd></div>
              <div><dt>{t('email')}</dt><dd><bdi dir="ltr">{user.email}</bdi></dd></div>
              <div><dt>{t('g0Batch')}</dt><dd>{t('aPrep')}</dd></div>
            </dl>
          </section>
        </div>
      </main>
    </div>
  );
}
