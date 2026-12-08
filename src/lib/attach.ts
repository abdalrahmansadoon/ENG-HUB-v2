import { readPdf } from './pdfText';

/** مرفقات المساعد: صورة تُصغَّر وتذهب للنموذج، وملف نصي أو PDF يُستخرج نصه ويصير مصدراً للمحادثة. */
export type AttachKind = 'image' | 'text' | 'pdf' | 'other';
export const MAX_ATTACH = 3;
export const MAX_IMAGES = 2;
/** حد الحجم الأصلي قبل القراءة (الصورة تُصغَّر، فتقبل أكبر). */
export const LIMIT_MB: Record<AttachKind, number> = { image: 20, pdf: 25, text: 1, other: 0 };
export const ACCEPT = 'image/*,application/pdf,.pdf,text/*,.txt,.md,.csv,.json,.py,.js,.ts,.c,.cpp,.java,.m,.tex,.sql,.xml,.html';
const TEXT_EXT = /\.(txt|md|csv|tsv|json|xml|html?|css|js|ts|tsx|jsx|py|c|h|cpp|hpp|java|m|sql|tex|log|ini|ya?ml)$/i;

export const kindOf = (f: { name: string; type: string }): AttachKind =>
  f.type.startsWith('image/') ? 'image' : f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf' : f.type.startsWith('text/') || TEXT_EXT.test(f.name) ? 'text' : 'other';

/** ما يبقى من الملف في المحادثة. images: صورة بصيغة data URL؛ pages: نص مقسّم ليختار المساعد الأقرب لكل سؤال. */
export interface Attachment { id: string; name: string; kind: Exclude<AttachKind, 'other'>; image?: string; pages?: string[] }
export type Refusal = 'aiAttachKind' | 'aiAttachBig' | 'aiAttachEmpty' | 'aiAttachFail';
export class AttachError extends Error { constructor(readonly key: Refusal) { super(key); } }

/** نص طويل إلى مقاطع قرابة 1500 حرف على حدود الفقرات، فيصلح له اختيار الأقرب للسؤال. */
export function chunks(text: string, size = 1500): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of text.replace(/\r/g, '').split(/\n{2,}/)) {
    if (cur && cur.length + part.length > size) { out.push(cur.trim()); cur = ''; }
    cur += `${part}\n\n`;
    while (cur.length > size * 1.5) { out.push(cur.slice(0, size).trim()); cur = cur.slice(size); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** أبعاد الصورة بعد التصغير (الضلع الأطول لا يتجاوز max). */
export const fit = (w: number, h: number, max = 1280) => { const k = Math.min(1, max / Math.max(w, h)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; };

/** صورة مصغّرة JPEG بصيغة data URL، أقل من 600 ألف حرف ليقبلها الخادم. */
export async function shrinkImage(file: Blob, chars = 590_000): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new AttachError('aiAttachFail');
  try {
    for (const [max, quality] of [[1280, 0.8], [1024, 0.7], [800, 0.6], [640, 0.5]] as const) {
      const { w, h } = fit(bitmap.width, bitmap.height, max);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new AttachError('aiAttachFail');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // الشفافية تصير بيضاء لا سوداء
      ctx.drawImage(bitmap, 0, 0, w, h);
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.length <= chars) return url;
    }
    throw new AttachError('aiAttachBig');
  } finally { bitmap.close(); }
}

/** يقرأ ملفاً مرفقاً؛ يرمي AttachError بمفتاح رسالة جاهز للعرض. */
export async function readAttachment(file: File): Promise<Attachment> {
  const kind = kindOf(file);
  if (kind === 'other') throw new AttachError('aiAttachKind');
  if (file.size > LIMIT_MB[kind] * 1024 * 1024) throw new AttachError('aiAttachBig');
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  try {
    if (kind === 'image') return { id, name: file.name, kind, image: await shrinkImage(file) };
    if (kind === 'text') {
      const pages = chunks((await file.text()).replace(/\u0000/g, ''));
      if (!pages.length) throw new AttachError('aiAttachEmpty');
      return { id, name: file.name, kind, pages };
    }
    const url = URL.createObjectURL(file);
    try {
      const pages = await readPdf(url);
      // ملف ممسوح ضوئياً: لا نص فيه.
      if (!pages.some((x) => x.length > 20)) throw new AttachError('aiAttachEmpty');
      return { id, name: file.name, kind, pages };
    } finally { URL.revokeObjectURL(url); }
  } catch (e) { throw e instanceof AttachError ? e : new AttachError('aiAttachFail'); }
}
