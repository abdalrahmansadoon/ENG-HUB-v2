import { Download, Eye, ExternalLink, File, FileArchive, FileImage, FileText, FileVideo, FolderOpen, Link2, Presentation, Share2, Copy } from '../../ui/brandIcons';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatShort } from '../../lib/dates';
import { downloadUrl, type FileType, type LibraryFile } from '../../lib/files';
import type { Key } from '../../lib/i18n';
import { useFeedback } from '../../ui/feedback';
import { Dialog } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import { viewKind } from '../../lib/viewer';
import { useViewer } from '../viewer/ViewerProvider';

export const fileIcons: Record<FileType, typeof File> = { pdf: FileText, image: FileImage, video: FileVideo, document: File, slides: Presentation, archive: FileArchive, drive: FolderOpen, link: Link2 };
export const fileTypeKeys: Record<FileType, Key> = { pdf: 'ftPdf', image: 'ftImage', video: 'ftVideo', document: 'ftDocument', slides: 'ftSlides', archive: 'ftArchive', drive: 'kind_drive', link: 'kind_link' };
const sourceKeys: Record<LibraryFile['source'], Key> = { item: 'srcItem', attachment: 'srcLecture', quiz: 'srcQuiz', task: 'srcTask' };

/** صف ملف: يفتح تفاصيله ومعاينته وأفعاله. */
export default function FileRow({ file, subject, tone }: { file: LibraryFile; subject?: string; tone?: number }) {
  const { t, lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const Icon = fileIcons[file.type];
  return (
    <li>
      <button type="button" className="row link file-row" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={`tile ${tone ? `tone-${tone}` : ''}`}><Icon size={22} aria-hidden /></span>
        <span className="row-main"><strong dir="auto">{file.name}</strong>
          <span className="meta"><span>{t(fileTypeKeys[file.type])}</span>{subject && <span>{subject}</span>}{file.from !== file.name && <span dir="auto">{file.from}</span>}<span>{formatShort(file.at, lang)}</span></span>
        </span>
      </button>
      {open && <FileDialog file={file} subject={subject} onClose={() => setOpen(false)} />}
    </li>
  );
}

function FileDialog({ file, subject, onClose }: { file: LibraryFile; subject?: string; onClose(): void }) {
  const { t, lang } = usePrefs();
  const { toast } = useFeedback();
  const download = downloadUrl(file.url);
  const view = useViewer();
  const viewable = viewKind(file.url) !== 'other';
  const copy = () => navigator.clipboard.writeText(file.url).then(() => toast('copied'), () => toast('errGeneric', true));
  // إلغاء نافذة المشاركة ليس خطأ.
  const share = () => navigator.share({ title: file.name, url: file.url }).catch((e) => { if ((e as Error).name !== 'AbortError') toast('errGeneric', true); });
  return (
    <Dialog title={file.name} onClose={onClose}>
      <div className="file-sheet">
        {file.type === 'image' && <img src={file.url} alt={file.name} className="file-preview" referrerPolicy="no-referrer" />}
        <dl className="facts">
          <div><dt>{t('fileKind')}</dt><dd>{t(fileTypeKeys[file.type])}</dd></div>
          {subject && <div><dt>{t('subject')}</dt><dd>{subject}</dd></div>}
          <div><dt>{t(sourceKeys[file.source])}</dt><dd><Link to={file.to} onClick={onClose} dir="auto">{file.from}</Link></dd></div>
          <div><dt>{t('addedOn')}</dt><dd>{formatShort(file.at, lang)}</dd></div>
          <div><dt>{t('host')}</dt><dd><bdi>{new URL(file.url).hostname}</bdi></dd></div>
        </dl>
        {viewable && <button type="button" className="btn primary" onClick={() => { onClose(); view({ url: file.url, name: file.name }); }}><Eye size={18} aria-hidden />{t('viewInApp')}</button>}
        <div className="actions">
          <a className="btn" href={file.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={18} aria-hidden />{t('openFile')}</a>
          {download && <a className="btn" href={download} target="_blank" rel="noopener noreferrer"><Download size={18} aria-hidden />{t('download')}</a>}
          <button type="button" className="btn" onClick={copy}><Copy size={18} aria-hidden />{t('copyLink')}</button>
          {'share' in navigator && <button type="button" className="btn" onClick={share}><Share2 size={18} aria-hidden />{t('share')}</button>}
        </div>
      </div>
    </Dialog>
  );
}
