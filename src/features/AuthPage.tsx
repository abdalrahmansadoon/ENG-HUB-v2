import Logo from '../ui/Logo';
import { Eye, EyeOff, Lock, Mail, Moon, NIcon, Sun, UserRound } from '../ui/brandIcons';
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
          <h1>{t('bWelcome')}</h1>
          <p className="b-lead">{t(demo ? 'demoNote' : 'bWelcomeNote')}</p>
          {demo ? (
            <div className="b-demo">
              <button className="btn primary" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>
              <button className="btn" onClick={() => run(() => auth.signIn('student@demo.local', ''))}>{t('asStudent')}</button>
            </div>
          ) : (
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
              <button className="btn block b-google" onClick={() => run(() => auth.google())}><NIcon name="globe" size={22} aria-hidden />{t('google')}</button>
            </>
          )}
          {isAndroid() && <ApkLink className="btn block" />}
        </section>
      </div>
      <aside className="auth-brand mat pattern-dark b-brand">
        <div className="b-brand-in">
          <Logo size={88} />
          <h2>{t('bHeadline')}</h2>
          <p>{t('bSub')}</p>
          <ul className="b-facts">
            {([['tasks', 'bFactTasks'], ['subjects', 'bFactSubjects'], ['quizzes', 'bFactQuizzes']] as const).map(([k, d]) => <li key={k}><b>{t(k)}</b><span>{t(d)}</span></li>)}
          </ul>
        </div>
      </aside>
    </main>
  );
}
