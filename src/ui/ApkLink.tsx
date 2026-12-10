import { Smartphone } from './brandIcons';
import { apkUrl, offersApk } from '../lib/pwa';
import { usePrefs } from './prefs';

/** تنزيل تطبيق أندرويد، لمن يتصفح من خارجه. */
export function ApkLink({ className = 'btn tonal' }: { className?: string }) {
  const { t } = usePrefs();
  if (!offersApk()) return null;
  return <a className={className} href={apkUrl} download="eng-hub.apk"><Smartphone size={18} aria-hidden />{t('downloadApk')}</a>;
}
