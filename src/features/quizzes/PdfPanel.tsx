import { Download, Eye, ExternalLink } from '../../ui/brandIcons';
import { downloadUrl } from '../../lib/files';
import { safeUrl } from '../../lib/video';
import { usePrefs } from '../../ui/prefs';
import { useViewer } from '../viewer/ViewerProvider';

/** ملف الاختبار: يُعرض داخل التطبيق، مع فتح خارجي وتنزيل. */
export default function PdfPanel({ url }: { url: string }) {
  const { t } = usePrefs();
  const view = useViewer();
  const href = safeUrl(url);
  const download = downloadUrl(url);
  if (!href) return null;
  return (
    <section className="card g2-pdfpanel">
      <div className="actions">
        <button type="button" className="btn primary" onClick={() => view({ url: href, name: t('openPdf') })}><Eye size={18} aria-hidden />{t('viewInApp')}</button>
        <a className="btn" href={href} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden />{t('openPdf')}</a>
        {download && <a className="btn" href={download} target="_blank" rel="noopener noreferrer"><Download size={18} aria-hidden />{t('download')}</a>}
      </div>
    </section>
  );
}
