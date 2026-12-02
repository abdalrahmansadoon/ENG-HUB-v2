import { useEffect, useState } from 'react';
import { useBackend, useSession } from '../../data/context';
import { configurePush, pushReady, syncPush } from '../../lib/push';
import { usePrefs } from '../../ui/prefs';
import { useChat } from '../chat/ChatProvider';
import { useInbox } from './inbox';

/** يبقي اشتراك الجهاز مطابقاً لإعدادات صاحبه: الأقسام الموقوفة والمحادثات المكتومة وساعات الهدوء واللغة. */
export function PushSync() {
  const { auth } = useBackend();
  const { user } = useSession();
  const { lang } = usePrefs();
  const { state, ready, reminders } = useInbox();
  const { muted } = useChat();
  const prefs = ready && muted ? JSON.stringify({ off: state.off, muted: [...muted].sort(), quietFrom: state.quietFrom, quietTo: state.quietTo, lang, reminders: reminders.map(({ id, at, to, text }) => ({ id, at, to, text })) }) : null;
  // لا نرسل كل ضغطة أثناء ضبط الأوقات.
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(prefs), 1200);
    return () => clearTimeout(timer);
  }, [prefs]);
  useEffect(() => {
    if (!settled || !pushReady()) return;
    configurePush({ uid: user.uid, token: () => auth.token(), prefs: JSON.parse(settled) });
    const again = () => { if (document.visibilityState === 'visible') void syncPush(); };
    document.addEventListener('visibilitychange', again);
    addEventListener('online', again);
    return () => { document.removeEventListener('visibilitychange', again); removeEventListener('online', again); };
  }, [settled, auth, user.uid]);
  return null;
}
