import { Download, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { downloadUrl, fileType } from '../../lib/files';
import { safeUrl } from '../../lib/video';
import { usePrefs } from '../../ui/prefs';

/** رابط معاينة داخل الصفحة لما يسمح مصدره بذلك: ملفات Cloudinary وDrive. */
export function previewUrl(url: string) {
  const href = safeUrl(url);
  if (!href) return '';
  const { hostname, pathname } = new URL(href);
  const drive = hostname === 'drive.google.com' && /\/file\/d\/([\w-]+)/.exec(pathname);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;
  return hostname === 'res.cloudinary.com' && fileType(href) === 'pdf' ? href : '';
}

/** ملف الاختبار: فتح وتنزيل ومعاينة. */
export default function PdfPanel({ url }: { url: string }) {
  const { t } = usePrefs();
  const [shown, setShown] = useState(false);
  const href = safeUrl(url);
  const download = downloadUrl(url);
  const preview = previewUrl(url);
  if (!href) return null;
  return (
    <section className="group">
      <div className="actions">
        <a className="btn primary" href={href} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden />{t('openPdf')}</a>
        {download && <a className="btn" href={download} target="_blank" rel="noopener noreferrer"><Download size={18} aria-hidden />{t('download')}</a>}
      </div>
      {preview && <details className="group pdf-preview" onToggle={(e) => setShown(e.currentTarget.open)}>
        <summary><span>{t('previewHere')}</span></summary>
        {shown && <><iframe src={preview} title={t('openPdf')} referrerPolicy="no-referrer" /><p className="muted">{t('previewFallback')}</p></>}
      </details>}
    </section>
  );
}
