import { percent } from './analytics';

export interface LectureFigures { total: number; studied: number; rate: number | null; watched: number | null }
/** المحاضرات: كم أنهى منها، ومتوسط نسبة المشاهدة فيما بدأه. watchPct نسبة كل محاضرة شوهد منها شيء. */
export function lectureFigures(ids: string[], studied: Set<string>, watchPct: Record<string, number>): LectureFigures {
  const done = ids.filter((id) => studied.has(id)).length;
  const seen = ids.filter((id) => (watchPct[id] ?? 0) > 0);
  const avg = seen.length ? Math.round(seen.reduce((n, id) => n + watchPct[id], 0) / seen.length) : null;
  return { total: ids.length, studied: done, rate: percent(done, ids.length), watched: avg };
}

export interface ScoreRow { score: number; total: number }
export interface QuizFigures { count: number; average: number | null; best: number | null; worst: number | null }
/** الاختبارات: المتوسط مرجّح بالدرجات الكلية، وأعلى وأدنى نسبة. */
export function quizFigures(rows: ScoreRow[]): QuizFigures {
  const scored = rows.filter((r) => r.total > 0);
  const pcts = scored.map((r) => Math.round((r.score / r.total) * 100));
  return {
    count: scored.length,
    average: percent(scored.reduce((n, r) => n + r.score, 0), scored.reduce((n, r) => n + r.total, 0)),
    best: pcts.length ? Math.max(...pcts) : null,
    worst: pcts.length ? Math.min(...pcts) : null,
  };
}

/** أول يوم يُحسب منه الطالب: يوم أول دخول، أو بداية الفترة إن لم يُسجّل. */
export function sinceKey(firstSeen: number, fallback: string, toKey: (d: Date) => string): string {
  if (!firstSeen) return fallback;
  const day = toKey(new Date(firstSeen));
  return day > fallback ? day : fallback;
}
