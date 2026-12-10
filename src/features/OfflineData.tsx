import { useHour12 } from '../lib/dates';
import { CloudDownload } from '../ui/brandIcons';
import { useEffect, useState } from 'react';
import { useBackend, useSession } from '../data/context';
import { keepStorage, lastSync, prefetch } from '../lib/offline';
import { useFeedback } from '../ui/feedback';
import { usePrefs } from '../ui/prefs';

/** يحمّل بيانات العضو في الخلفية عند الفتح، ويتيح التحميل اليدوي من الملف الشخصي. */
export function useOfflineSync() {
  const { store, demo } = useBackend();
  const { user, can } = useSession();
  const all = can('tasks');
  const [at, setAt] = useState(() => lastSync(user.uid));
  const [busy, setBusy] = useState(false);
  const sync = async (force: boolean) => {
    if (busy) return 0;
    setBusy(true);
    try { const n = await prefetch(store, user.uid, all, force); if (n) setAt(lastSync(user.uid)); return n; } finally { setBusy(false); }
  };
  // بعد استقرار التطبيق لا قبله، كي لا نزاحم تحميل الصفحة الأولى.
  useEffect(() => {
    if (demo) return;
    const timer = setTimeout(() => { void sync(false); void keepStorage(); }, 6000);
    const again = () => void sync(false);
    addEventListener('online', again);
    return () => { clearTimeout(timer); removeEventListener('online', again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid, all]);
  return { at, busy, sync };
}

export function OfflineSync() { useOfflineSync(); return null; }

export function OfflineData() {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const { at, busy, sync } = useOfflineSync();
  const when = at ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short', hour12: useHour12() }).format(at) : null;
  return (
    <>
      <p className="muted">{when ? <>{t('offlineLast')} <bdi>{when}</bdi></> : t('offlineNever')}</p>
      <button className="btn tonal" disabled={busy} onClick={async () => { const n = await sync(true); toast(n ? 'offlineDone' : 'offlineFail', !n); }}>
        <CloudDownload size={18} aria-hidden />{t(busy ? 'offlineBusy' : 'offlineNow')}
      </button>
      <p className="muted">{t('offlineHelp')}</p>
    </>
  );
}
