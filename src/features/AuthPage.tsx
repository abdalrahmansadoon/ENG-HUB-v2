import Logo from '../ui/Logo';

import { useState } from 'react';
import { useBackend } from '../data/context';
import { useFeedback } from '../ui/feedback';
import { ApkLink } from '../ui/ApkLink';
import { Field, Form } from '../ui/kit';
import { usePrefs } from '../ui/prefs';

/** الدخول وإنشاء الحساب: بطاقة واحدة بتبويبين. */
export default function AuthPage() {
  const { auth, demo } = useBackend();
  const { t, lang, setLang } = usePrefs();
  const { run, toast } = useFeedback();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <main className="a-auth">
      <section className="a-card">
        <header className="a-head">
          <span className="a-logo" dir="ltr"><span className="wm">Enghub</span><Logo size={36} /></span>
          <p className="a-hi">{t('g0Welcome')} <bdi className="num">Enghub</bdi></p>
          <h1>{t(creating ? 'g0SignUpTitle' : 'signIn')}</h1>
          <p className="a-sub">{t(creating ? 'g0SignUpSub' : 'g0SignInSub')}</p>
        </header>
        <div className="segmented a-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!creating} onClick={() => setCreating(false)}>{t('signIn')}</button>
          <button type="button" role="tab" aria-selected={creating} onClick={() => setCreating(true)}>{t('signUp')}</button>
        </div>
        <Form submitLabel={t(creating ? 'signUp' : 'signIn')}
          onSubmit={() => run(() => (creating ? auth.signUp(name.trim(), email.trim(), password) : auth.signIn(email.trim(), password)))}>
          {creating && <Field label={t('g0FullName')}><input required maxLength={60} pattern=".*\S.*" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
          <Field label={t('email')}><input type="email" required dir="ltr" autoComplete="email" placeholder="name@eng.cu.edu.eg" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={t('password')}><input type="password" required minLength={6} dir="ltr" autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {!creating && <button type="button" className="text-btn a-forgot" onClick={async () => {
            if (!email.trim()) { toast('errEmail', true); return; }
            if (await run(() => auth.resetPassword(email.trim()))) toast('resetSent');
          }}>{t('forgot')}</button>}
        </Form>
        <button type="button" className="btn block a-google" onClick={() => run(() => auth.google())}>{t('google').replace('Google', '')}<bdi className="num">Google</bdi></button>
        <footer className="a-foot">
          <button type="button" className="text-btn" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button>
          <ApkLink className="text-btn" />
        </footer>
      </section>
      {demo && (
        <div className="a-demo">
          <p>{t('demoNote')}</p>
          <div className="row-flex">
            <button className="btn primary" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>
            <button className="btn" onClick={() => run(() => auth.signIn('student@demo.local', ''))}>{t('asStudent')}</button>
          </div>
        </div>
      )}
    </main>
  );
}
