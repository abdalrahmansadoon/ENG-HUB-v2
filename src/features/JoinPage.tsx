import { Clock, Languages, LogOut, Send, ShieldOff, UserPlus } from '../ui/brandIcons';
import { useEffect, useState } from 'react';
import { useBackend } from '../data/context';
import { NOW, type AuthUser } from '../data/store';
import type { Gate } from '../lib/perms';
import { forgetPush } from '../lib/push';
import { useFeedback } from '../ui/feedback';
import { usePrefs } from '../ui/prefs';

const content = {
  join: { Icon: UserPlus, title: 'joinTitle', text: 'joinText' },
  pending: { Icon: Clock, title: 'pendingTitle', text: 'pendingText' },
  suspended: { Icon: ShieldOff, title: 'suspendedTitle', text: 'suspendedText' },
} as const;

/** ما يراه من لم يُقبل بعد أو أُوقف حسابه. يتغير تلقائياً حين يقرر المشرف. */
export default function JoinPage({ state, user, name }: { state: Exclude<Gate, 'ok'>; user: AuthUser; name: string }) {
  const { store, auth, demo } = useBackend();
  const { t, lang, setLang } = usePrefs();
  const { run } = useFeedback();
  const [busy, setBusy] = useState(false);
  const { Icon, title, text } = content[state];
  // من لا يدخل المحتوى لا تصله إشعاراته.
  useEffect(() => forgetPush(), []);
  const send = async () => {
    setBusy(true);
    await run(() => store.set(`members/${user.uid}`, { status: 'pending', name, email: user.email.slice(0, 200), at: NOW, by: user.uid }), 'requestSent');
    setBusy(false);
  };
  return (
    <main className="gate">
      <div className="gate-card">
        <div className="gate-art mat"><Icon size={40} aria-hidden /></div>
        <div className="gate-body">
          <div role="status">
            <h1>{t(title)}</h1>
            <p>{t(text)}</p>
          </div>
          <p className="muted"><bdi>{name}</bdi><br /><bdi dir="ltr">{user.email}</bdi></p>
          {state === 'join' && <button type="button" className="btn primary block" disabled={busy || !user.email} aria-busy={busy} onClick={send}><Send size={18} className="flip" aria-hidden />{t('sendRequest')}</button>}
          {demo && <button type="button" className="btn block" onClick={() => run(() => auth.signIn('admin@demo.local', ''))}>{t('asAdmin')}</button>}
          <div className="actions">
            <button type="button" className="btn" onClick={() => run(() => auth.signOut())}><LogOut size={18} className="flip" aria-hidden />{t('signOut')}</button>
            <button type="button" className="btn" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages size={18} aria-hidden />{lang === 'ar' ? 'English' : 'العربية'}</button>
          </div>
        </div>
      </div>
    </main>
  );
}
