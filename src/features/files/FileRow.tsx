import { Download, Eye, ExternalLink, File, FileArchive, FileImage, FileText, FileVideo, FolderOpen, Link2, NIcon, Presentation, Share2, Copy } from '../../ui/brandIcons';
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

export type FileCategory = 'lectures' | 'sheets' | 'exams' | 'resources' | 'tasks' | 'quizzes';
/** تصنيف الملف في المكتبة: من مصدره، أو من قسم المحتوى الذي أتى منه. */
export const fileCategory = (f: LibraryFile): FileCategory =>
  f.source === 'task' ? 'tasks' : f.source === 'quiz' ? 'quizzes' : f.source === 'attachment' ? 'lectures' : f.item?.category ?? 'resources';
const catKeys: Record<FileCategory, Key> = { lectures: 'lectures', sheets: 'sheets', exams: 'examsShort', resources: 'resources', tasks: 'tasks', quizzes: 'quizzes' };
const catTags: Record<FileCategory, string> = { lectures: 'blue', sheets: 'cyan', exams: 'gray', resources: 'gray', tasks: 'amber', quizzes: 'gray' };

/** صف ملف (أو بطاقته في المصفوفة): يفتح تفاصيله ومعاينته وأفعاله. */
export default function FileRow({ file, subject }: { file: LibraryFile; subject?: string; tone?: number }) {
  const { t } = usePrefs();
  const [open, setOpen] = useState(false);
  const Icon = fileIcons[file.type];
  const cat = fileCategory(file);
  return (
    <li className="g1-file">
      <button type="button" className="g1-file-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={`tile ${cat === 'sheets' || cat === 'exams' ? 'cyan' : ''}`}><Icon size={22} aria-hidden /></span>
        <span className="g1-fmain">
          <strong dir="auto">{file.name}</strong>
          <span className="g1-fsub" dir="auto"><bdi>{subject || file.from}</bdi> <i aria-hidden>·</i> {t(fileTypeKeys[file.type])}</span>
        </span>
        <span className={`tag ${catTags[cat]} g1-ftag`}>{t(catKeys[cat])}</span>
        <NIcon name="arrow-left" size={18} className="flip g1-fgo" aria-hidden />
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
