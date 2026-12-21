import { BadgeCheck, Camera, Download, KeyRound, LogOut, ShieldCheck, NIcon } from '../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import type { ShellContext } from '../Layout';
import { streakKey } from '../lib/home';
import { useBackend, useSession } from '../data/context';
import { upload, uploadsReady } from '../lib/cloudinary';
import { install, isIos, isStandalone, offersApk, useCanInstall } from '../lib/pwa';
import { ApkLink } from '../ui/ApkLink';
import { useFeedback } from '../ui/feedback';
import { Avatar, Field, PageHead } from '../ui/kit';
import { usePrefs } from '../ui/prefs';
import { memberTone } from '../ui/tone';
import { PhoneSwitch, Switch } from './inbox/Switches';
import { OfflineData } from './OfflineData';
import ProfileDetails from './people/ProfileDetails';
import { useProfileInfo } from './people/useProfileInfo';

/** بطاقة بعنوان، فتُقرأ الصفحة أقساماً لا قائمة طويلة. */
function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`f-panel pf-section ${className}`}><h2>{title}</h2>{children}</section>;
}

export default function ProfilePage() {
  const { auth, store, demo } = useBackend();
  const { user, name, photoURL, isAdmin, staff } = useSession();
  const { t, lang, setLang, dark, setTheme, clock, setClock } = usePrefs();
  const { run, toast } = useFeedback();
  const { planner } = useOutletContext<ShellContext>();
  const info = useProfileInfo(user.uid).info;
  const [value, setValue] = useState(name);
  const [progress, setProgress] = useState<number | null>(null);
  const canInstall = useCanInstall();
  const canPhoto = !demo && uploadsReady;
  const streak = planner.loading || planner.error ? 0 : planner.streak;
  // الصورة تُرفع إلى Cloudinary ثم يُكتب رابطها في الملف الشخصي (القواعد تقبل Cloudinary وGoogle فقط).
  const changePhoto = async (file: File) => {
    setProgress(0);
    await run(async () => { const url = await upload(file, setProgress, 'image'); await store.set(`profiles/${user.uid}`, { name, photoURL: url }); }, 'saved');
    setProgress(null);
  };
  return (
    <>
      <PageHead title={t('fProfile')}><p>{t('fProfileSub')}</p></PageHead>
      <header className="pf-hero mat pattern-dark">
        <Avatar name={name} url={photoURL} size="large" tone={memberTone(user.uid)} />
        <div className="pf-id">
          <h2><bdi>{name}</bdi></h2>
          <p className="pf-mail"><bdi dir="ltr">{user.email}</bdi>{info?.section && <> · <bdi>{info.section}</bdi></>}</p>
          <div className="pf-tags">
            {streak > 0 && <span className="pf-tag"><NIcon name="bolt" size={15} aria-hidden />{t(streakKey(streak)).replace('{n}', String(streak))}</span>}
            <span className="pf-tag is-role">{(isAdmin || staff) && <ShieldCheck size={14} aria-hidden />}{t(isAdmin ? 'admin' : staff ? 'helper' : 'member')}</span>
            {user.emailVerified && <span className="pf-tag"><BadgeCheck size={14} aria-hidden />{t('emailVerified')}</span>}
          </div>
          {progress !== null && <p role="status" className="pf-up">{t('uploading')} <bdi>{progress}%</bdi></p>}
        </div>
        {canPhoto && (
          <label className="btn primary pf-photo-btn">
            <Camera size={18} aria-hidden />{t('photoChange')}
            <input type="file" accept="image/*" hidden disabled={progress !== null} onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void changePhoto(f); }} />
          </label>
        )}
      </header>
      {!user.emailVerified && <div className="notice"><p>{t('verifyNote')}</p><button className="btn small" onClick={() => run(() => auth.verifyEmail(), 'sent')}>{t('sendVerify')}</button></div>}
      <div className="pf-layout">
        <div className="pf-col pf-wide">
          <Section title={t('fBasicData')}>
            <ProfileDetails dirty={value.trim() !== name && value.trim() !== ''} onSave={() => store.set(`profiles/${user.uid}`, { name: value.trim(), photoURL })}
              lead={<div className="two">
                <Field label={t('name')}><input required maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
                <Field label={t('email')}><input readOnly dir="ltr" value={user.email ?? ''} /></Field>
              </div>} />
          </Section>
          <Section title={t('fSecurity')}>
            <ul className="pf-rows">
              {!demo && <li>
                <span className="f-ico"><KeyRound size={22} aria-hidden /></span>
                <span className="pf-row-text"><strong>{t('profilePassword')}</strong><small>{t('fPasswordHint')}</small></span>
                <button type="button" className="btn small" onClick={() => run(async () => { await auth.resetPassword(user.email); toast('resetSent'); })}>{t('fChange')}</button>
              </li>}
              <li>
                <span className="f-ico is-cyan"><LogOut size={22} className="flip" aria-hidden /></span>
                <span className="pf-row-text"><strong>{t('fSession')}</strong><small><bdi dir="ltr">{user.email}</bdi></small></span>
                <button type="button" className="btn small danger-solid" onClick={() => run(() => auth.signOut())}>{t('signOut')}</button>
              </li>
              {demo && <li>
                <span className="f-ico is-ink"><ShieldCheck size={22} aria-hidden /></span>
                <span className="pf-row-text"><strong>{t(isAdmin ? 'asStudent' : 'asAdmin')}</strong></span>
                <button type="button" className="btn small" onClick={() => run(() => auth.signIn(isAdmin ? 'student@demo.local' : 'admin@demo.local', ''))}>{t(isAdmin ? 'asStudent' : 'asAdmin')}</button>
              </li>}
            </ul>
          </Section>
        </div>
        <div className="pf-col">
          <Section title={t('fPreferences')}>
            <div className="f-setting"><span>{t('darkMode')}</span><Switch on={dark} label={t('darkMode')} onChange={(next) => setTheme(next ? 'dark' : 'light')} /></div>
            <div className="f-setting"><span>{t('language')}</span>
              <span className="pf-chips" role="group" aria-label={t('language')}>
                <button type="button" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>العربية</button>
                <button type="button" aria-pressed={lang === 'en'} lang="en" onClick={() => setLang('en')}>English</button>
              </span>
            </div>
            <div className="f-setting"><span>{t('clockFormat')}</span>
              <span className="pf-chips" role="group" aria-label={t('clockFormat')}>
                <button type="button" aria-pressed={clock === '12'} onClick={() => setClock('12')}>{t('clock12')}</button>
                <button type="button" aria-pressed={clock === '24'} onClick={() => setClock('24')}>{t('clock24')}</button>
              </span>
            </div>
            <div className="f-setting"><span>{t('fPhoneAlerts')}</span><PhoneSwitch /></div>
            <Link className="text-btn" to="/notifications">{t('notificationSettings')}</Link>
          </Section>
          <Section title={t('offlineTitle')}><OfflineData /></Section>
          <Section title={t('app')}>
            {isStandalone() ? <p className="muted">{t('installed')}</p>
              : canInstall ? <button className="btn tonal" onClick={() => run(install)}><Download size={18} aria-hidden />{t('install')}</button>
              : <p className="muted">{t(isIos() ? 'installIos' : 'installMenu')}</p>}
            {offersApk() && <><ApkLink className="btn outline-ink" /><p className="muted">{t('apkNote')}</p></>}
          </Section>
        </div>
      </div>
    </>
  );
}
