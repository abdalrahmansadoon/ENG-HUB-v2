import Logo from '../ui/Logo';
import { Eye, EyeOff, Lock, Mail, Moon, Sun, UserRound } from '../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { useBackend } from '../data/context';
import { isAndroid } from '../lib/pwa';
import { ApkLink } from '../ui/ApkLink';
import { useFeedback } from '../ui/feedback';
import { Form } from '../ui/kit';
import { usePrefs } from '../ui/prefs';

/** حقل بأيقونة ثابتة في طرفه، وزر إظهار كلمة المرور اختيارياً. */
function IconField({ label, icon, children, end }: { label: string; icon: ReactNode; children: ReactNode; end?: ReactNode }) {
  return (
    <label className="field b-field">
      <span>{label}</span>
      <span className="b-input">{children}<i className="b-ico" aria-hidden>{icon}</i>{end}</span>
    </label>
  );
}

function GoogleMark() {
  return <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-2.9-.4-4.3H24v8.1h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 6-8.8 6-15.2Z" />
    <path fill="#34A853" d="M24 44c5.6 0 10.3-1.9 13.7-5.2L31 33.6c-1.9 1.3-4.3 2-7 2-5.4 0-10-3.7-11.6-8.6H5.5v5.3A20.7 20.7 0 0 0 24 44Z" />
    <path fill="#FBBC05" d="M12.4 27a12.8 12.8 0 0 1 0-8.1v-5.3H5.5a20 20 0 0 0 0 18.7l6.9-5.3Z" />
    <path fill="#EA4335" d="M24 10.3c3 0 5.6 1 7.7 3l5.8-5.8A19.6 19.6 0 0 0 24 2 20.7 20.7 0 0 0 5.5 13.6l6.9 5.3c1.6-4.9 6.2-8.6 11.6-8.6Z" />
  </svg>;
}

export default function AuthPage() {
  const { auth, demo } = useBackend();
  const { t, lang, setLang, dark, setTheme } = usePrefs();
  const { run, toast } = useFeedback();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);

  return (
    <main className="auth b-auth">
      <div className="auth-side b-auth-side">
        <header className="b-top">
          <span className="b-logo"><span className="wm" dir="ltr">Enghub</span><Logo size={36} /></span>
          <span className="b-top-tools">
            <button type="button" className="b-chip" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'العربية'}</button>
            <button type="button" className="b-chip b-chip-icon" aria-label={t(dark ? 'bLight' : 'bDark')} onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}</button>
          </span>
        </header>
        <section className="b-form">
          <p className="auth-welcome">{t('bWelcome')}</p>
          <h1>{t(creating ? 'signUp' : 'signIn')}</h1>
          <p className="b-lead">{t('bWelcomeNote')}</p>
          <>
              <div className="b-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={!creating} onClick={() => setCreating(false)}>{t('signIn')}</button>
                <button type="button" role="tab" aria-selected={creating} onClick={() => setCreating(true)}>{t('bNewAccount')}</button>
              </div>
              <Form submitLabel={t(creating ? 'signUp' : 'bEnter')}
                onSubmit={() => run(() => (creating ? auth.signUp(name.trim(), email.trim(), password) : auth.signIn(email.trim(), password)))}>
                {creating && <IconField label={t('name')} icon={<UserRound size={20} />}><input required maxLength={60} pattern=".*\S.*" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></IconField>}
                <IconField label={t('email')} icon={<Mail size={20} />}><input type="email" required dir="ltr" autoComplete="email" placeholder="name@eng.cu.edu.eg" value={email} onChange={(e) => setEmail(e.target.value)} /></IconField>
                <IconField label={t('password')} icon={<Lock size={20} />}
                  end={<button type="button" className="b-eye" aria-label={t(shown ? 'bHidePass' : 'bShowPass')} aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}</button>}>
                  <input type={shown ? 'text' : 'password'} required minLength={6} dir="ltr" autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                </IconField>
                {!creating && <button type="button" className="text-btn b-forgot" onClick={async () => {
                  if (!email.trim()) { toast('errEmail', true); return; }
                  if (await run(() => auth.resetPassword(email.trim()))) toast('resetSent');
                }}>{t('forgot')}</button>}
              </Form>
              <div className="b-or"><span>{t('bOr')}</span></div>
              <button className="btn block b-google" onClick={() => run(() => auth.google())}><GoogleMark />{t('google')}</button>
          </>
          {demo && <div className="b-demo">
            <p className="muted">{t('demoNote')}</p>
            <button className="btn" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>
            <button className="btn" onClick={() => run(() => auth.signIn('student@demo.local', ''))}>{t('asStudent')}</button>
          </div>}
          {isAndroid() && <ApkLink className="btn block" />}
        </section>
      </div>
    </main>
  );
}
