import type { PartState, Watch } from '../data/types';

/** فترات شوهدت فعلاً بالثواني، مرتبة وغير متداخلة. */
export type Span = [number, number];
const MAX_SPANS = 40;
export const REQUIRED_DEFAULT = 80;

export function addSpan(spans: Span[], from: number, to: number): Span[] {
  if (!(to > from) || from < 0) return spans;
  const merged: Span[] = [];
  for (const [a, b] of [...spans, [from, to] as Span].sort((x, y) => x[0] - y[0])) {
    const last = merged[merged.length - 1];
    // فجوة أقل من ثانية ونصف تُعد متصلة.
    if (last && a <= last[1] + 1.5) last[1] = Math.max(last[1], b); else merged.push([a, b]);
  }
  // عند كثرة الفترات نُسقط أقصرها: لا نضيف أبداً ما لم يُشاهد.
  while (merged.length > MAX_SPANS) {
    merged.splice(merged.reduce((s, x, i) => (x[1] - x[0] < merged[s][1] - merged[s][0] ? i : s), 0), 1);
  }
  return merged;
}
export const encodeSpans = (spans: Span[]) => spans.map(([a, b]) => `${Math.floor(a)}-${Math.ceil(b)}`).join(',');
export function decodeSpans(raw: unknown): Span[] {
  if (typeof raw !== 'string') return [];
  return raw.split(',').reduce<Span[]>((all, piece) => {
    const [a, b] = piece.split('-').map(Number);
    return Number.isFinite(a) && Number.isFinite(b) ? addSpan(all, a, b) : all;
  }, []);
}

/**
 * هل الانتقال بين قراءتين تشغيل متصل؟ التقدم يجب ألا يسبق الساعة (بحساب السرعة)،
 * فالقفز إلى الأمام لا يُحتسب مشاهدة.
 */
export const continuous = (from: number, to: number, elapsedMs: number, rate: number) =>
  to > from && elapsedMs >= 0 && to - from <= (elapsedMs / 1000) * Math.max(rate, 0.25) + 2;

export function partPercent(part?: PartState): number {
  if (!part || !(part.dur > 0)) return 0;
  const covered = decodeSpans(part.seen).reduce((n, [a, b]) => n + Math.max(0, Math.min(b, part.dur) - a), 0);
  return Math.min(100, Math.round((covered / part.dur) * 100));
}
/** نسبة المحاضرة كلها: موزونة بالمدة إن عُرفت كل المدد، وإلا متوسط الأجزاء. */
export function lecturePercent(ids: string[], watch?: Pick<Watch, 'parts'> | null): number {
  if (!ids.length) return 0;
  const states = ids.map((id) => watch?.parts[id]);
  if (states.every((s) => s && s.dur > 0)) {
    const total = states.reduce((n, s) => n + s!.dur, 0);
    return Math.round(states.reduce((n, s) => n + partPercent(s) * s!.dur, 0) / total);
  }
  return Math.round(states.reduce((n, s) => n + partPercent(s), 0) / ids.length);
}

/** يدمج نسختين (هذا الجهاز وقاعدة البيانات): ما شوهد يُجمع، والموضع من الأحدث. */
export function mergeWatch<T extends Pick<Watch, 'parts' | 'views' | 'at'>>(a: T, b: Pick<Watch, 'parts' | 'views' | 'at'>): T {
  const parts: Record<string, PartState> = { ...a.parts };
  for (const [id, other] of Object.entries(b.parts ?? {})) {
    const mine = parts[id];
    if (!mine) { parts[id] = other; continue; }
    const newer = other.at > mine.at ? other : mine;
    const seen = decodeSpans(other.seen).reduce((all, [x, y]) => addSpan(all, x, y), decodeSpans(mine.seen));
    parts[id] = { pos: newer.pos, at: newer.at, dur: newer.dur || mine.dur || other.dur, seen: encodeSpans(seen) };
  }
  return { ...a, parts, views: Math.max(a.views, b.views ?? 0), at: Math.max(a.at, b.at ?? 0) };
}

/** من أين نستأنف؟ صفر إن كان في البداية أو قارب النهاية. */
export const resumeAt = (part?: PartState) => (part && part.pos > 5 && (!part.dur || part.pos < part.dur - 10) ? Math.floor(part.pos) : 0);

/** "1:02:05" أو "4:09" */
export function timeText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
