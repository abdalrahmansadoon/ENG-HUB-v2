import { useState } from 'react';
import { disablePush, enablePush, pushConfigured, usePushStatus } from '../../lib/push';
import { useFeedback } from '../../ui/feedback';
import { usePrefs } from '../../ui/prefs';

/** مفتاح تبديل بثيم الموقع (role=switch). */
export function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange(next: boolean): void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="f-switch" disabled={disabled} onClick={() => onChange(!on)} />;
}

/** مفتاح إشعارات هذا الجهاز: خادم الإشعارات إن وُجد، وإلا إذن المتصفح. */
export function PhoneSwitch() {
  const { t } = usePrefs();
  const { run } = useFeedback();
  const push = usePushStatus();
  const supported = typeof Notification !== 'undefined';
  const [permission, setPermission] = useState(supported ? Notification.permission : 'denied');
  const on = pushConfigured ? push === 'on' : permission === 'granted';
  // دون خادم لا يُسحب الإذن من الصفحة، وإن حُجب فلا طريق لطلبه
  const locked = pushConfigured ? !on && (push === 'blocked' || push === 'unsupported') : !supported || permission !== 'default';
  return (
    <Switch on={on} label={t('fPhoneAlerts')} disabled={locked}
      onChange={(next) => {
        if (pushConfigured) void run(next ? enablePush : disablePush);
        else void run(async () => setPermission(await Notification.requestPermission()));
      }} />
  );
}
