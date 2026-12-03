import { ChevronDown, ChevronUp, Minus, Plus, Search } from 'lucide-react';
import 'pdfjs-dist/web/pdf_viewer.css';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { fixArabic, logicalRuns } from '../../lib/arabic';
import { normalize } from '../../lib/search';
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

function Page({ doc, n, width, ratio, root, query }: { doc: PDFDocumentProxy; n: number; width: number; ratio: number; root: HTMLElement | null; query: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(0);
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
        setDrawn((d) => d + 1); }).catch(() => { /* أُلغي */ });
      });
    });
    return () => { gone = true; task?.cancel(); words?.cancel(); };
  }, [doc, n, near, width]);
  // إبراز الكلمات المطابقة للبحث (بتوحيد الكتابة العربية).
  useEffect(() => {
    const spans = layer.current?.querySelectorAll<HTMLElement>('span:not(.markedContent)') ?? [];
    const wanted = normalize(query);
    spans.forEach((sp) => sp.classList.toggle('is-hit', !!wanted && normalize(sp.textContent ?? '').includes(wanted)));
  }, [query, drawn]);
  return <div ref={box} className="vw-page" dir="ltr" lang="en" data-page={n} style={{ width, height: width * ratio }}>
    <canvas ref={canvas} style={{ width, height: width * ratio }} />
    <div ref={layer} className="textLayer vw-text-layer" />
  </div>;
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
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<number[]>([]);
  const [at, setAt] = useState(0);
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
  // نص كل الصفحات يُقرأ مرة واحدة عند أول بحث، ثم يُبحث فيه دون اتصال.
  const texts = useRef<string[] | null>(null);
  useEffect(() => {
    const wanted = normalize(query);
    if (!doc || !wanted) { setHits([]); return; }
    let gone = false;
    void (async () => {
      if (!texts.current) {
        const all: string[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const c = await (await doc.getPage(i)).getTextContent();
          const runs = c.items.flatMap((x) => ('str' in x ? [{ text: x.str, y: x.transform[5] as number }] : []));
          all.push(normalize(logicalRuns(runs).map((l) => l.items.map((r) => (l.flipped ? fixArabic(r.text) : r.text)).join(l.flipped ? '' : ' ')).join(' ')));
        }
        texts.current = all;
      }
      if (gone) return;
      const found = texts.current.flatMap((x, i) => (x.includes(wanted) ? [i + 1] : []));
      setHits(found); setAt(0);
      if (found.length) jump(found[0]);
    })();
    return () => { gone = true; };
  }, [doc, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d: number) => { if (!hits.length) return; const k = (at + d + hits.length) % hits.length; setAt(k); jump(hits[k]); };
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
        <div className="vw-find vw-group" dir="auto">
          <Search size={16} aria-hidden />
          <input type="search" aria-label={t('viewFind')} placeholder={t('viewFind')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') step(e.shiftKey ? -1 : 1); }} />
          {query.trim() !== '' && <span className="vw-find-count" aria-live="polite"><bdi>{hits.length ? `${at + 1}/${hits.length}` : t('viewNoHits')}</bdi></span>}
          <button type="button" className="icon-btn" aria-label={t('viewFindPrev')} disabled={!hits.length} onClick={() => step(-1)}><ChevronUp size={18} aria-hidden /></button>
          <button type="button" className="icon-btn" aria-label={t('viewFindNext')} disabled={!hits.length} onClick={() => step(1)}><ChevronDown size={18} aria-hidden /></button>
        </div>
      </div>
      <div className="vw-pages" ref={setBox} onScroll={current} tabIndex={0} aria-label={t('viewPages')}>
        {Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} width={width} ratio={ratio} root={box} query={query} />)}
      </div>
    </div>
  );
}
