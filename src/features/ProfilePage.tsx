import { BadgeCheck, Bell, Camera, Lock, ChartColumn, CloudDownload, Download, KeyRound, LogOut, NotebookPen, Palette, ShieldCheck, Smartphone, UserRound } from '../ui/brandIcons';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useBackend, useSession } from '../data/context';
import { upload, uploadsReady } from '../lib/cloudinary';
import type { Lang } from '../lib/i18n';
import { install, isIos, isStandalone, offersApk, useCanInstall } from '../lib/pwa';
import { ApkLink } from '../ui/ApkLink';
import { useFeedback } from '../ui/feedback';
import { Avatar, Field, Form, Select } from '../ui/kit';
import { usePrefs, type Theme } from '../ui/prefs';
import { memberTone } from '../ui/tone';
import { DeviceAlerts } from './inbox/DeviceAlerts';
import { OfflineData } from './OfflineData';
import ProfileDetails from './people/ProfileDetails';

/** بطاقة قسم بعنوان وأيقونة، فتُقرأ الصفحة أقساماً لا قائمة طويلة. */
function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <section className="card pad prof-section"><h2>{icon}{title}</h2>{children}</section>;
}

export default function ProfilePage() {
  const { auth, store, demo } = useBackend();
  const { user, name, photoURL, isAdmin, staff, can } = useSession();
  const { t, lang, setLang, theme, setTheme, clock, setClock } = usePrefs();
  const { run, toast } = useFeedback();
  const [value, setValue] = useState(name);
  const [progress, setProgress] = useState<number | null>(null);
  const canInstall = useCanInstall();
  const canPhoto = !demo && uploadsReady;
  // الصورة تُرفع إلى Cloudinary ثم يُكتب رابطها في الملف الشخصي (القواعد تقبل Cloudinary وGoogle فقط).
  const changePhoto = async (file: File) => {
    setProgress(0);
    await run(async () => { const url = await upload(file, setProgress, 'image'); await store.set(`profiles/${user.uid}`, { name, photoURL: url }); }, 'saved');
    setProgress(null);
  };
  const shortcuts: [string, string, ReactNode][] = [['/stats', t('stats'), <ChartColumn size={18} aria-hidden />], ['/notes', t('notes'), <NotebookPen size={18} aria-hidden />], ['/notifications', t('notifications'), <Bell size={18} aria-hidden />]];
  return (
    <div className="prof-layout">
      <aside className="prof-aside">
      <header className="prof-hero mat pattern-dark">
        <div className="prof-photo">
          <Avatar name={name} url={photoURL} size="large" tone={memberTone(user.uid)} />
          {canPhoto && (
            <label className="prof-camera" title={t('photoChange')}>
              <Camera size={18} aria-hidden /><span className="sr">{t('photoChange')}</span>
              <input type="file" accept="image/*" disabled={progress !== null} onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void changePhoto(f); }} />
            </label>
          )}
        </div>
        <div className="prof-id">
          <h1><bdi>{name}</bdi></h1>
          <p className="prof-mail" dir="ltr">{user.email}</p>
          <div className="prof-tags">
            {(isAdmin || staff) && <span className="tag accepted"><ShieldCheck size={13} aria-hidden /> {t(isAdmin ? 'admin' : 'helper')}</span>}
            <span className={user.emailVerified ? 'tag done' : 'tag day-tag'}>{user.emailVerified && <BadgeCheck size={13} aria-hidden />} {t(user.emailVerified ? 'emailVerified' : 'emailNotVerified')}</span>
          </div>
          {progress !== null && <p role="status" className="prof-up">{t('uploading')} <bdi>{progress}%</bdi></p>}
        </div>
      </header>
      <nav className="prof-links" aria-label={t('profileShortcuts')}>
        {shortcuts.map(([to, label, icon]) => <Link key={to} to={to} className="prof-link"><span className="oct small">{icon}</span><span>{label}</span></Link>)}
        {can('members') && <Link to="/admin" className="prof-link"><span className="oct small"><ShieldCheck size={18} aria-hidden /></span><span>{t("adminPage")}</span></Link>}
      </nav>
      {demo && <button className="btn block" onClick={() => run(() => auth.signIn(isAdmin ? 'student@demo.local' : 'admin@demo.local', ''))}>{t(isAdmin ? 'asStudent' : 'asAdmin')}</button>}
      <button className="btn danger block" onClick={() => run(() => auth.signOut())}><LogOut size={18} className="flip" aria-hidden />{t('signOut')}</button>
      </aside>
      <div className="prof-main">
      {!user.emailVerified && <div className="notice"><p>{t('verifyNote')}</p><button className="btn small" onClick={() => run(() => auth.verifyEmail(), 'sent')}>{t('sendVerify')}</button></div>}
      <div className="profile-grid">
        <Section icon={<UserRound size={20} aria-hidden />} title={t('profileAccount')}>
          <Form submitLabel={t('save')} disabled={!value.trim() || value.trim() === name}
            onSubmit={() => run(() => store.set(`profiles/${user.uid}`, { name: value.trim(), photoURL }), 'saved')}>
            <Field label={t('name')}><input required maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
          </Form>
          <dl className="prof-facts">
            <div><dt>{t('email')}</dt><dd dir="ltr">{user.email}</dd></div>
          </dl>
          {!demo && <button type="button" className="btn tonal" onClick={() => run(async () => { await auth.resetPassword(user.email); toast('resetSent'); })}><KeyRound size={18} aria-hidden />{t('profilePassword')}</button>}
        </Section>
        <Section icon={<Lock size={20} aria-hidden />} title={t('profilePrivacy')}>
          <ProfileDetails />
        </Section>
        <Section icon={<Palette size={20} aria-hidden />} title={t('profileLook')}>
          <div className="two">
            <Field label={t('language')}><Select value={lang} onChange={(e) => setLang(e.target.value as Lang)}><option value="ar">العربية</option><option value="en">English</option></Select></Field>
            <Field label={t('clockFormat')}><Select value={clock} onChange={(e) => setClock(e.target.value as '12' | '24')}><option value="12">{t('clock12')}</option><option value="24">{t('clock24')}</option></Select></Field>
            <Field label={t('theme')}><Select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}><option value="system">{t('themeSystem')}</option><option value="light">{t('themeLight')}</option><option value="dark">{t('themeDark')}</option></Select></Field>
          </div>
        </Section>
        <Section icon={<Bell size={20} aria-hidden />} title={t('notifications')}>
          <DeviceAlerts />
          <Link className="text-btn" to="/notifications">{t('notificationSettings')}</Link>
        </Section>
        <Section icon={<CloudDownload size={20} aria-hidden />} title={t('offlineTitle')}>
          <OfflineData />
        </Section>
        <Section icon={<Smartphone size={20} aria-hidden />} title={t('app')}>
          {isStandalone() ? <p className="muted">{t('installed')}</p>
            : canInstall ? <button className="btn tonal" onClick={() => run(install)}><Download size={18} aria-hidden />{t('install')}</button>
            : <p className="muted">{t(isIos() ? 'installIos' : 'installMenu')}</p>}
          {offersApk() && <><ApkLink /><p className="muted">{t('apkNote')}</p></>}
        </Section>
      </div>
      </div>
    </div>
  );
}
