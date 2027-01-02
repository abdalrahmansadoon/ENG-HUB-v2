import type { Card } from '../../data/types';

/** نص البطاقة للتصدير: المعادلات تبقى بصيغتها لأن الصورة والطباعة لا تحمّلان KaTeX. */
const plain = (s: string) => s.replace(/\$\$?/g, '').replace(/\*\*|__/g, '');

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** يفتح نافذة طباعة بالبطاقات المحددة (يختار المستخدم «حفظ كـ PDF» من نافذة الطباعة). */
export function printCards(cards: { card: Card; deck: string }[], dir: 'rtl' | 'ltr', labels: { q: string; a: string; title: string }): boolean {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;inset-inline-end:0;inset-block-end:0;inline-size:0;block-size:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) { frame.remove(); return false; }
  const body = cards.map(({ card, deck }) => `<section><small>${esc(deck)}</small><h2>${labels.q}</h2><p>${esc(plain(card.front))}</p><h2>${labels.a}</h2><p>${esc(plain(card.back))}</p></section>`).join('');
  doc.open();
  doc.write(`<!doctype html><html dir="${dir}"><head><meta charset="utf-8"><title>${esc(labels.title)}</title><style>
    body{font:16px/1.7 'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#0f172a;margin:24px}
    section{break-inside:avoid;border:1px solid #cbd5e1;border-radius:12px;padding:16px 20px;margin-block:0 14px}
    small{color:#52647c}h2{font-size:12px;color:#2563eb;margin:10px 0 2px}p{margin:0;font-size:18px;white-space:pre-wrap}
  </style></head><body>${body}</body></html>`);
  doc.close();
  const go = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60_000); };
  setTimeout(go, 150);
  return true;
}

/** يرسم بطاقة واحدة (سؤال وجواب) على لوحة ويحفظها صورة PNG. */
export async function saveCardImage(card: Card, dir: 'rtl' | 'ltr', labels: { q: string; a: string }): Promise<boolean> {
  const W = 900, pad = 48;
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) return false;
  const font = "'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif";
  const wrap = (ctx: CanvasRenderingContext2D, text: string, size: number) => {
    ctx.font = `600 ${size}px ${font}`;
    const out: string[] = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > W - pad * 2 && line) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    return out;
  };
  const q = wrap(probe, plain(card.front), 30), a = wrap(probe, plain(card.back), 26);
  const H = pad * 2 + 30 + q.length * 44 + 40 + 30 + a.length * 40;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return false;
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#eaf1ff'; ctx.fillRect(pad / 2, pad / 2, W - pad, 30 + q.length * 44 + pad);
  ctx.direction = dir; ctx.textAlign = dir === 'rtl' ? 'right' : 'left';
  const x = dir === 'rtl' ? W - pad : pad;
  let y = pad + 20;
  ctx.font = `700 18px ${font}`; ctx.fillStyle = '#2563eb'; ctx.fillText(labels.q, x, y); y += 40;
  ctx.font = `600 30px ${font}`; ctx.fillStyle = '#0f172a'; q.forEach((l) => { ctx.fillText(l, x, y); y += 44; });
  y += 40;
  ctx.font = `700 18px ${font}`; ctx.fillStyle = '#087588'; ctx.fillText(labels.a, x, y); y += 36;
  ctx.font = `600 26px ${font}`; ctx.fillStyle = '#0f172a'; a.forEach((l) => { ctx.fillText(l, x, y); y += 40; });
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `card-${card.id}.png`;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** ملاحظة واحدة للطباعة (حفظ PDF من نافذة الطباعة). */
export function printNote(title: string, body: string, tags: string[], dir: 'rtl' | 'ltr'): boolean {
  return printCards([{ card: { id: 'n', front: title, back: `${body}${tags.length ? `\n\n#${tags.join(' #')}` : ''}` } as Card, deck: '' }], dir, { q: '', a: '', title });
}
