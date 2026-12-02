import { Minus, Plus } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** يحمّل المكتبة عند أول ملف PDF فقط (نحو 400KB وعامل 1MB)، فلا تثقل بقية التطبيق. */
async function open(url: string): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  return pdfjs.getDocument({ url, withCredentials: false }).promise;
}

function Page({ doc, n, width, ratio, root }: { doc: PDFDocumentProxy; n: number; width: number; ratio: number; root: HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n <= 2);
  // الصفحات القريبة من الشاشة فقط تُرسم، والبعيدة تفرَّغ لتبقى الذاكرة صغيرة.
  useEffect(() => {
    const el = box.current;
    if (!el || !root) return;
    const watch = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: '900px 0px' });
    watch.observe(el);
    return () => watch.disconnect();
  }, [root]);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    if (!near) { el.width = 0; el.height = 0; return; }
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    let gone = false;
    void doc.getPage(n).then((page) => {
      if (gone) return;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (width / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
      el.width = viewport.width; el.height = viewport.height;
      task = page.render({ canvas: el, viewport });
      task.promise.catch(() => { /* أُلغي الرسم */ });
    });
    return () => { gone = true; task?.cancel(); };
  }, [doc, n, near, width]);
  return <div ref={box} className="vw-page" data-page={n} style={{ width, height: width * ratio }}><canvas ref={canvas} style={{ width, height: width * ratio }} /></div>;
}

/** PDF صفحة تحت صفحة بتكبير وانتقال لصفحة. يفشل بهدوء (onFail) إن منع المصدر قراءته، فيعرض الأب بديلاً. */
export default function PdfStage({ url, onFail }: { url: string; onFail(): void }) {
  const { t } = usePrefs();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(0);
  useEffect(() => {
    let gone = false;
    let loaded: PDFDocumentProxy | null = null;
    open(url).then(async (d) => {
      loaded = d;
      const first = await d.getPage(1);
      const v = first.getViewport({ scale: 1 });
      if (!gone) { setRatio(v.height / v.width); setDoc(d); } else void d.destroy();
    }).catch((e) => { console.warn('pdf', e); if (!gone) onFail(); });
    return () => { gone = true; void loaded?.destroy(); };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  // عرض الصفحة يتبع عرض الحاوية فتملؤها على الهاتف وعلى الحاسوب.
  useEffect(() => {
    if (!box) return;
    const measure = () => setFit(Math.min(box.clientWidth - 16, 1100));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, [box]);
  const width = Math.max(fit, 200) * zoom;
  const current = () => {
    if (!box) return;
    const mid = box.scrollTop + box.clientHeight / 2;
    const pages = [...box.querySelectorAll<HTMLElement>('.vw-page')];
    const hit = pages.findIndex((p) => p.offsetTop + p.offsetHeight > mid);
    setPage((hit < 0 ? pages.length : hit + 1));
  };
  const jump = (n: number) => box?.querySelector<HTMLElement>(`[data-page="${n}"]`)?.scrollIntoView({ block: 'start' });
  if (!doc) return <Status loading />;
  return (
    <div className="vw-pdf">
      <div className="vw-toolbar" dir="ltr">
        <button type="button" className="icon-btn" aria-label={t('viewZoomOut')} onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><Minus size={18} aria-hidden /></button>
        <span className="vw-zoom-label" aria-live="polite"><bdi>{Math.round(zoom * 100)}%</bdi></span>
        <button type="button" className="icon-btn" aria-label={t('viewZoomIn')} onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><Plus size={18} aria-hidden /></button>
        <label className="vw-page-no">{t('viewPage')}
          <input type="number" min={1} max={doc.numPages} value={page} onChange={(e) => { const n = Math.min(doc.numPages, Math.max(1, Number(e.target.value) || 1)); setPage(n); jump(n); }} />
          <span>/ <bdi>{doc.numPages}</bdi></span>
        </label>
      </div>
      <div className="vw-pages" ref={setBox} onScroll={current} tabIndex={0} aria-label={t('viewPages')}>
        {Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} width={width} ratio={ratio} root={box} />)}
      </div>
    </div>
  );
}
