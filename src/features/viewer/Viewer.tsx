import { Copy, Download, ExternalLink, NIcon, X } from '../../ui/brandIcons';
import { useEffect, useId, useRef, useState } from 'react';
import { downloadUrl } from '../../lib/files';
import { officeEmbed, previewUrl, viewKind } from '../../lib/viewer';
import { resolveMedia } from '../../lib/video';
import { useFeedback } from '../../ui/feedback';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';
import VideoPlayer from '../subjects/VideoPlayer';
import ImageStage from './ImageStage';
import PdfStage from './PdfStage';

export interface ViewFile { url: string; name?: string }
const noop = { onSample() {}, onBreak() {}, onPlay() {}, onStop() {}, onEnded() {} };

function TextStage({ url }: { url: string }) {
  const { t } = usePrefs();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch(url, { signal: abort.signal }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((x) => setText(x.length > 400_000 ? `${x.slice(0, 400_000)}\n…` : x)).catch((e) => { if (e.name !== 'AbortError') setFailed(true); });
    return () => abort.abort();
  }, [url]);
  if (failed) return <p className="notice">{t('viewFailed')}</p>;
  return text === null ? <Status loading /> : <pre className="vw-text" dir="auto">{text}</pre>;
}

/** عارض الملفات داخل التطبيق: PDF وصور وفيديو وصوت ونص، ومستندات أوفيس وDrive عبر عارضيهما. */
export default function Viewer({ file, onClose }: { file: ViewFile; onClose(): void }) {
  const { t } = usePrefs();
  const { toast } = useFeedback();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [pdfFailed, setPdfFailed] = useState(false);
  const kind = viewKind(file.url);
  const name = file.name || decodeURIComponent(new URL(file.url).pathname.split('/').pop() ?? '') || t('openFile');
  const download = downloadUrl(file.url);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => { el.close(); opener?.focus?.(); };
  }, []);
  const media = resolveMedia(file.url);
  let body;
  if (kind === 'pdf' && !pdfFailed) body = <PdfStage url={file.url} onFail={() => setPdfFailed(true)} />;
  else if (kind === 'image') body = <ImageStage url={file.url} name={name} />;
  else if (kind === 'video' && media && media.type !== 'link') body = <div className="vw-video"><VideoPlayer media={media} title={name} resume={0} events={noop} /></div>;
  else if (kind === 'embed' && media?.type === 'embed') body = <div className="vw-video"><VideoPlayer media={media} title={name} resume={0} events={noop} /></div>;
  else if (kind === 'audio') body = <div className="vw-center"><audio src={file.url} controls autoPlay aria-label={name} /></div>;
  else if (kind === 'text') body = <TextStage url={file.url} />;
  else if (kind === 'office') body = <><iframe className="vw-frame" src={officeEmbed(file.url)} title={name} referrerPolicy="no-referrer" /><p className="vw-note">{t('viewOffice')}</p></>;
  else if (kind === 'drive' || (kind === 'pdf' && pdfFailed && previewUrl(file.url))) body = <iframe className="vw-frame" src={previewUrl(file.url)} title={name} referrerPolicy="no-referrer" />;
  else body = <div className="vw-center"><p>{t(kind === 'pdf' ? 'viewPdfBlocked' : 'viewNone')}</p></div>;
  return (
    <dialog ref={ref} className="viewer" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header className="vw-head mat">
        <button type="button" className="text-btn is-close" aria-label={t('close')} onClick={onClose}><NIcon name="arrow-right" size={18} className="flip" aria-hidden /><span className="hide-m">{t('back')}</span><X size={18} className="show-m" aria-hidden /></button>
        <div className="vw-title"><h2 id={id} dir="auto" title={name}>{name}</h2><p className="muted"><bdi>{kind.toUpperCase()}</bdi></p></div>
        <button type="button" className="icon-btn" aria-label={t('copyLink')} title={t('copyLink')} onClick={() => navigator.clipboard.writeText(file.url).then(() => toast('copied'), () => toast('errGeneric', true))}><Copy size={20} aria-hidden /></button>
        <a className="icon-btn" href={file.url} target="_blank" rel="noopener noreferrer" aria-label={t('openFile')} title={t('openFile')}><ExternalLink size={20} aria-hidden /></a>
        {download && <a className="btn primary small vw-dl" href={download}><Download size={18} aria-hidden />{t('download')}</a>}
      </header>
      <div className="vw-body">{body}</div>
    </dialog>
  );
}
