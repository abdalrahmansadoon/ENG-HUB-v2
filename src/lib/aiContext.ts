/** ما يعرفه المساعد عن المنصة: ملخص موادك ومهامك ومحاضراتك، ومقاطع الملف الأقرب لسؤالك. نقي، ويُختبر. */
export interface PlatformInput {
  subjects: string[];
  open: { title: string; subject: string; due: string; late: boolean }[];
  lectures: { subject: string; titles: string[] }[];
}

const SUBJECT_TITLES = 25;
const TASKS = 8;

export function platformSummary(p: PlatformInput, max = 2500): string {
  const lines: string[] = [];
  if (p.subjects.length) lines.push(`مواد الطالب: ${p.subjects.join('، ')}`);
  if (p.open.length) {
    lines.push('مهامه المفتوحة (الأقرب موعداً أولاً):');
    for (const t of p.open.slice(0, TASKS)) lines.push(`- ${t.title} (${t.subject}) الموعد ${t.due}${t.late ? ' [متأخرة]' : ''}`);
  } else lines.push('لا مهام مفتوحة عند الطالب الآن.');
  for (const l of p.lectures) if (l.titles.length) lines.push(`محاضرات ${l.subject}: ${l.titles.slice(0, SUBJECT_TITLES).join(' | ')}`);
  return lines.join('\n').slice(0, max);
}

const marks = /[ً-ٰٟـ]/g;
const words = (s: string) => s.replace(marks, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);

/** أصلح صفحات الملف لسؤال: الأعلى تطابقاً بكلماته، وإلا الصفحات الأولى؛ مرتبة بترقيمها وضمن ميزانية الحروف. */
export function pickPages(pages: string[], question: string, budget = 6000, each = 2000): string {
  if (!pages.length) return '';
  const q = new Set(words(question));
  const scored = pages.map((text, i) => {
    const found = new Map<string, number>();
    for (const w of words(text)) if (q.has(w)) found.set(w, (found.get(w) ?? 0) + 1);
    let score = 0;
    for (const n of found.values()) score += 1 + Math.min(n, 3) * 0.25;
    return { i, text, score };
  });
  const ranked = scored.some((s) => s.score > 0) ? scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.i - b.i) : scored;
  const chosen: typeof scored = [];
  let used = 0;
  for (const s of ranked) {
    const size = Math.min(each, s.text.length);
    if (!size || used + size > budget) continue;
    chosen.push(s); used += size;
  }
  return chosen.sort((a, b) => a.i - b.i).map((s) => `[صفحة ${s.i + 1}]\n${s.text.slice(0, each)}`).join('\n');
}
