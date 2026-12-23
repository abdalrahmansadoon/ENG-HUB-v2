import { FileDown, ImageDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { usePrefs } from './prefs';

async function downloadImage(title: string, lines: string[], rtl: boolean, picture?: string) {
  const image = picture ? await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = picture;
  }) : null;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const width = 1200;
  const padding = 72;
  ctx.font = '28px "IBM Plex Sans Arabic", Arial, sans-serif';
  const wrapped: string[] = [];
  for (const line of lines.flatMap((s) => s.split('\n'))) {
    let row = '';
    for (const word of line.split(/\s+/)) {
      const next = row ? `${row} ${word}` : word;
      if (row && ctx.measureText(next).width > width - padding * 2) { wrapped.push(row); row = word; }
      else row = next;
    }
    wrapped.push(row);
  }
  canvas.width = width;
  const imageHeight = image ? Math.min(450, (width - padding * 2) * image.height / image.width) : 0;
  canvas.height = Math.max(300, 180 + wrapped.length * 44 + padding + imageHeight);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 0, width, 12);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  const x = rtl ? width - padding : padding;
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 38px "IBM Plex Sans Arabic", Arial, sans-serif';
  ctx.fillText(title, x, 82, width - padding * 2);
  ctx.font = '28px "IBM Plex Sans Arabic", Arial, sans-serif';
  wrapped.forEach((line, i) => ctx.fillText(line, x, 145 + i * 44, width - padding * 2));
  if (image) {
    const w = image.width * imageHeight / image.height;
    ctx.drawImage(image, (width - w) / 2, 180 + wrapped.length * 44, w, imageHeight);
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 80) || 'export'}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

/** Print uses the browser's Save as PDF option and preserves the displayed content. */
export default function ExportActions({ title, lines, children, image = true, picture }: { title: string; lines: string[]; children?: ReactNode; image?: boolean; picture?: string }) {
  const { lang } = usePrefs();
  const ar = lang === 'ar';
  const [printing, setPrinting] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!printing) return;
    let cancelled = false;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    void document.fonts.ready.then(() => {
      if (!cancelled) requestAnimationFrame(() => { if (!cancelled) { window.print(); done(); } });
    });
    return () => { cancelled = true; window.removeEventListener('afterprint', done); };
  }, [printing]);
  return <div className="export-actions no-print">
    <button type="button" className="btn small" onClick={() => setPrinting(true)}><FileDown size={17} aria-hidden />PDF</button>
    {image && <button type="button" className="btn small" onClick={async () => {
      try { await downloadImage(title, lines, ar, picture); setFailed(false); } catch { setFailed(true); }
    }}><ImageDown size={17} aria-hidden />{ar ? 'صورة' : 'Image'}</button>}
    {failed && <span role="alert">{ar ? 'تعذر تحميل الصورة للتصدير.' : 'The image could not be loaded for export.'}</span>}
    {printing && createPortal(<article className="export-print" dir={ar ? 'rtl' : 'ltr'}>
      <h1>{title}</h1>{children ?? lines.map((line, i) => <p key={i}>{line}</p>)}
    </article>, document.body)}
  </div>;
}
