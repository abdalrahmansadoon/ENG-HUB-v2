import { BellRing, X } from 'lucide-react';
import { useState } from 'react';
import { disablePush, enablePush, pushConfigured, usePushStatus } from '../../lib/push';
import { isIos, isStandalone } from '../../lib/pwa';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';

/** حالة تنبيهات هذا الجهاز وزر تفعيلها، في الملف الشخصي وإعدادات الإشعارات. */
export function DeviceAlerts() {
  const { t } = usePrefs();
  const { run } = useFeedback();
  const push = usePushStatus();
  const supported = typeof Notification !== 'undefined';
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');
  const ask = <button type="button" className="btn tonal" onClick={() => run(enablePush)}><BellRing size={18} aria-hidden />{t('enableNotifications')}</button>;

  if (pushConfigured && push === 'unsupported') return <p className="muted">{t(isIos() && !isStandalone() ? 'pushIos' : 'notificationsNone')}</p>;
  if (pushConfigured) {
    return (
      <div className="device-alerts">
        <p className="muted" role="status">{t(({ blocked: 'notificationsBlocked', ask: 'pushScope', off: 'pushOffNote', pending: 'pushPending', on: 'pushOn', error: 'pushError', unsupported: 'notificationsNone' } as const)[push])}</p>
        {(push === 'ask' || push === 'off') && ask}
        {push === 'error' && <button type="button" className="btn tonal" onClick={() => run(enablePush)}>{t('retry')}</button>}
        {push === 'on' && <button type="button" className="btn" onClick={() => run(disablePush)}>{t('pushTurnOff')}</button>}
      </div>
    );
  }
  // دون خادم إشعارات: تنبيهات المتصفح أثناء فتح الموقع فقط.
  return (
    <div className="device-alerts">
      <p className="muted">{t(!supported ? 'notificationsNone' : permission === 'granted' ? 'notificationsOn' : permission === 'denied' ? 'notificationsBlocked' : 'browserAlertsNote')}</p>
      {supported && permission === 'default' && <button type="button" className="btn tonal" onClick={() => run(async () => setPermission(await Notification.requestPermission()))}><BellRing size={18} aria-hidden />{t('enableNotifications')}</button>}
    </div>
  );
}

const LATER = 'enghub.push.later';

/** دعوة تظهر مرة في الرئيسية لمن لم يقرر بعد. */
export function PushPrompt() {
  const { t } = usePrefs();
  const { run } = useFeedback();
  const push = usePushStatus();
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(LATER) !== null; } catch { return true; } });
  if (push !== 'ask' || hidden) return null;
  return (
    <aside className="notice push-prompt" aria-label={t('notifications')}>
      <BellRing size={22} aria-hidden />
      <p>{t('pushPrompt')}</p>
      <button type="button" className="btn small primary" onClick={() => run(enablePush)}>{t('enableNotifications')}</button>
      <button type="button" className="icon-btn plain" aria-label={t('notNow')} onClick={() => {
        try { localStorage.setItem(LATER, '1'); } catch { /* التخزين غير متاح */ }
        setHidden(true);
      }}><X size={18} aria-hidden /></button>
    </aside>
  );
}
