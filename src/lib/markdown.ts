import { splitMath } from './math';

/** ماركداون خفيف لإجابات المساعد: عناوين، قوائم، كود، اقتباس، وتأكيد داخل السطر. لا HTML أبداً؛ يُرسم عناصر React. */
export type Block =
  | { type: 'p' | 'quote' | 'math'; text: string }
  | { type: 'h'; level: 1 | 2 | 3; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'code'; text: string; lang: string }
  | { type: 'hr' };

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) out.push({ type: 'p', text: para.join('\n') }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], trimmed = line.trim();
    const fence = /^```\s*([\w+#-]*)\s*$/.exec(trimmed);
    if (fence) {
      flush();
      const code: string[] = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i].trim()); i++) code.push(lines[i]);
      out.push({ type: 'code', text: code.join('\n'), lang: fence[1] });
      continue;
    }
    if (trimmed.startsWith('$$')) {
      const same = trimmed.length > 4 && trimmed.endsWith('$$');
      const body = [same ? trimmed.slice(2, -2) : trimmed.slice(2)];
      if (!same) for (i++; i < lines.length; i++) { const l = lines[i].trim(); if (l.endsWith('$$')) { body.push(l.slice(0, -2)); break; } body.push(l); }
      const text = body.join('\n').trim();
      if (text) { flush(); out.push({ type: 'math', text }); continue; }
    }
    if (!trimmed) { flush(); continue; }
    if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s/g, ''))) { flush(); out.push({ type: 'hr' }); continue; }
    const head = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
    if (head) { flush(); out.push({ type: 'h', level: Math.min(3, head[1].length) as 1 | 2 | 3, text: head[2] }); continue; }
    const bullet = /^\s*[-*+•]\s+(.+)$/.exec(line), number = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (bullet || number) {
      flush();
      const type = bullet ? 'ul' : 'ol';
      const last = out[out.length - 1];
      // عنصر جديد في قائمة من النوع نفسه، وإلا قائمة جديدة.
      const item = (bullet ?? number)![1];
      if (last?.type === type && para.length === 0 && lines[i - 1]?.trim()) last.items.push(item); else out.push({ type, items: [item] });
      continue;
    }
    if (trimmed.startsWith('>')) { flush(); const t = trimmed.replace(/^>\s?/, ''); const last = out[out.length - 1]; if (last?.type === 'quote' && lines[i - 1]?.trim().startsWith('>')) last.text += `\n${t}`; else out.push({ type: 'quote', text: t }); continue; }
    para.push(line);
  }
  flush();
  return out;
}

export type Span = { type: 'text' | 'b' | 'i' | 'code'; value: string } | { type: 'math' | 'mathblock'; value: string };

const emphasis = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*|__[^_\n]+?__)|(\*[^*\s][^*\n]*?\*)/g;
const MARK = /\uE000(\d+)\uE001/g;

/** تأكيد داخل السطر؛ المعادلات تُحمى أولاً حتى لا تُكسر عبارة مثل $a*b$، وتعمل داخل الخط العريض. */
export function parseInline(text: string): Span[] {
  const raw: string[] = [];
  const guarded = splitMath(text).map((p) => {
    if (p.type === 'text') return p.value;
    raw.push(p.type === 'block' ? `$$${p.value}$$` : `$${p.value}$`);
    return `\uE000${raw.length - 1}\uE001`;
  }).join('');
  const restore = (v: string) => v.replace(MARK, (_, n) => raw[Number(n)]);
  const out: Span[] = [];
  const plain = (v: string) => {
    for (const part of splitMath(restore(v))) out.push(part.type === 'text' ? { type: 'text', value: part.value } : { type: part.type === 'block' ? 'mathblock' : 'math', value: part.value });
  };
  let at = 0;
  for (const m of guarded.matchAll(emphasis)) {
    if (m.index > at) plain(guarded.slice(at, m.index));
    if (m[1]) out.push({ type: 'code', value: restore(m[1].slice(1, -1)) });
    else if (m[2]) out.push({ type: 'b', value: restore(m[2].slice(2, -2)) });
    else out.push({ type: 'i', value: restore(m[3].slice(1, -1)) });
    at = m.index + m[0].length;
  }
  if (at < guarded.length) plain(guarded.slice(at));
  return out;
}
