export interface Chapter { at: number; title: string }

/** «1:02:03» أو «12:30» → ثوانٍ، أو null */
export function parseClock(text: string): number | null {
  const m = text.trim().match(/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/);
  if (!m) return null;
  const sec = Number(m[3]);
  if (sec > 59) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + sec;
}

export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** فهرس يكتبه المشرف سطراً لكل فصل: «12:30 قاعدة لوبيتال». الأسطر غير الصالحة تُهمل. */
export function parseChapters(text: string): Chapter[] {
  const out: Chapter[] = [];
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^(\S+)\s+(.+)$/);
    const at = m ? parseClock(m[1]) : null;
    if (m && at !== null) out.push({ at, title: m[2].trim().slice(0, 120) });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 60);
}

export const chaptersText = (chapters: Chapter[] = []) => chapters.map((c) => `${clockOf(c.at)} ${c.title}`).join('\n');

/** الفصل الجاري عند هذه الثانية */
export function currentChapter(chapters: Chapter[], at: number): number {
  let found = -1;
  chapters.forEach((c, i) => { if (c.at <= at + 1) found = i; });
  return found;
}
