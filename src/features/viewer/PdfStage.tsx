import { Minus, Plus } from '../../ui/brandIcons';
import 'pdfjs-dist/web/pdf_viewer.css';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { fixArabic, logicalRuns } from '../../lib/arabic';
import { Status } from '../../ui/kit';
import { usePrefs } from '../../ui/prefs';

/** يحمّل المكتبة عند أول ملف PDF فقط (نحو 400KB وعامل 1MB)، فلا تثقل بقية التطبيق. */
async function open(url: string): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  // الخرائط والخطوط القياسية محلية: بدونها تُرسم الحروف العربية وغيرها من الخطوط غير المضمّنة مشوّهة أو متداخلة.
  const base = new URL('./pdfjs/', document.baseURI).href;
  return pdfjs.getDocument({ url, withCredentials: false, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, useSystemFonts: false }).promise;
}

function Page({ doc, n, width, ratio, root }: { doc: PDFDocumentProxy; n: number; width: number; ratio: number; root: HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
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
    const text = layer.current;
    if (!near) { el.width = 0; el.height = 0; text?.replaceChildren(); return; }
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    let words: { cancel(): void } | null = null;
    let gone = false;
    void doc.getPage(n).then((page) => {
      if (gone) return;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (width / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
      el.width = viewport.width; el.height = viewport.height;
      task = page.render({ canvas: el, viewport });
      task.promise.catch(() => { /* أُلغي الرسم */ });
      // طبقة نص حقيقية فوق الصورة: تُحدَّد وتُنسخ ويُبحث فيها بترتيب القراءة الصحيح، ولا تعيد ترتيب الحروف.
      if (!text) return;
      const css = page.getViewport({ scale: width / base.width });
      text.replaceChildren();
      text.style.setProperty('--scale-factor', String(css.scale));
      text.style.setProperty('--total-scale-factor', String(css.scale));
      void import('pdfjs-dist').then(({ TextLayer }) => {
        if (gone) return;
        const layerTask = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: css });
        words = layerTask;
        layerTask.render().then(() => { if (gone) return; const spans = [...text.querySelectorAll<HTMLElement>('span:not(.markedContent)')];
        const top = (el: HTMLElement) => parseFloat(el.style.top) || el.offsetTop;
        // عربية مشكّلة بترتيب العرض: يُصحَّح ترتيب النص في كل سطر ليُنسخ ويُبحث فيه كما يُقرأ.
        for (const line of logicalRuns(spans.map((el) => ({ el, text: el.textContent ?? '', y: top(el) })), 4)) {
          if (!line.flipped) continue;
          const anchor = line.items[line.items.length - 1].el.nextSibling;
          for (const { el } of line.items) { el.textContent = fixArabic(el.textContent ?? ''); text.insertBefore(el, anchor); }
        }
        }).catch(() => { /* أُلغي */ });
      });
    });
    return () => { gone = true; task?.cancel(); words?.cancel(); };
  }, [doc, n, near, width]);
  return <div ref={box} className="vw-page" dir="ltr" lang="en" data-page={n} style={{ width, height: width * ratio }}>
    <canvas ref={canvas} style={{ width, height: width * ratio }} />
    <div ref={layer} className="textLayer vw-text-layer" />
  </div>;
}

/** مصغّر صفحة في الشريط الجانبي: يُرسم عند اقترابه من الظهور فقط. */
function Thumb({ doc, n, ratio, root, here, onPick }: { doc: PDFDocumentProxy; n: number; ratio: number; root: HTMLElement | null; here: boolean; onPick(): void }) {
  const box = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(n <= 6);
  const W = 150;
  useEffect(() => {
    const el = box.current;
    if (!el || !root) return;
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { root, rootMargin: '400px 0px' });
    watch.observe(el);
    return () => watch.disconnect();
  }, [root]);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !near) return;
    let gone = false;
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    void doc.getPage(n).then((page) => {
      if (gone) return;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (W / base.width) * 1.5 });
      el.width = viewport.width; el.height = viewport.height;
      task = page.render({ canvas: el, viewport });
      task.promise.catch(() => { /* أُلغي */ });
    });
    return () => { gone = true; task?.cancel(); };
  }, [doc, n, near]);
  return <button ref={box} type="button" className="vw-thumb" aria-current={here ? 'page' : undefined} aria-label={`${n}`} onClick={onPick} style={{ blockSize: W * ratio }}><canvas ref={canvas} style={{ inlineSize: W, blockSize: W * ratio }} /></button>;
}

/** PDF صفحة تحت صفحة بتكبير وانتقال لصفحة. يفشل بهدوء (onFail) إن منع المصدر قراءته، فيعرض الأب بديلاً. */
export default function PdfStage({ url, onFail }: { url: string; onFail(): void }) {
  const { t } = usePrefs();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [ratio, setRatio] = useState(1.414);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [side, setSide] = useState<HTMLElement | null>(null);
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
        <div className="vw-group" role="group" aria-label={t('viewZoom')}>
        <button type="button" className="icon-btn" aria-label={t('viewZoomOut')} onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><Minus size={18} aria-hidden /></button>
        <span className="vw-zoom-label" aria-live="polite"><bdi>{Math.round(zoom * 100)}%</bdi></span>
        <button type="button" className="icon-btn" aria-label={t('viewZoomIn')} onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><Plus size={18} aria-hidden /></button>
        </div>
        <label className="vw-page-no vw-group">{t('viewPage')}
          <input type="number" min={1} max={doc.numPages} value={page} onChange={(e) => { const n = Math.min(doc.numPages, Math.max(1, Number(e.target.value) || 1)); setPage(n); jump(n); }} />
          <span>/ <bdi>{doc.numPages}</bdi></span>
        </label>
      </div>
      <div className="vw-split">
        <div className="vw-pages" ref={setBox} onScroll={current} tabIndex={0} aria-label={t('viewPages')}>
          {Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} width={width} ratio={ratio} root={box} />)}
        </div>
        <aside className="vw-thumbs" ref={setSide} aria-label={t('rcPages')}>
          <p className="mono">{t('rcPages')}</p>
          {Array.from({ length: doc.numPages }, (_, i) => <Thumb key={i} doc={doc} n={i + 1} ratio={ratio} root={side} here={page === i + 1} onPick={() => { setPage(i + 1); jump(i + 1); }} />)}
        </aside>
      </div>
    </div>
  );
}
