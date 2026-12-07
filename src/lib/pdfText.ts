import { fixArabic, logicalRuns } from './arabic';

/** نص صفحات PDF للمساعد (حتى max صفحة). المكتبة تُحمّل عند أول استعمال فقط. تفشل إن منع المصدر قراءة الملف. */
export async function readPdf(url: string, max = 80): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  const base = new URL('./pdfjs/', document.baseURI).href;
  const doc = await pdfjs.getDocument({ url, withCredentials: false, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, useSystemFonts: false }).promise;
  const pages: string[] = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, max); n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      const runs = content.items.flatMap((x) => ('str' in x && x.str.trim() ? [{ text: x.str, y: x.transform[5] as number }] : []));
      // عربية مشكّلة بترتيب العرض تُعاد لترتيبها المنطقي كما في عارض الملفات.
      const lines = logicalRuns(runs, 3).map((line) => line.items.map((r) => (line.flipped ? fixArabic(r.text) : r.text)).join(' '));
      pages.push(lines.join('\n').replace(/[ \t]+/g, ' ').trim());
    }
  } finally { void doc.destroy(); }
  return pages;
}
