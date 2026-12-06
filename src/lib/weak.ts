export interface Scored { quizId: string; title: string; score: number; total: number; itemIds: string[] }
export interface WeakSpot { quizId: string; title: string; percent: number; itemIds: string[] }

/** أضعف اختبار: أقل نسبة تحت الحد. يُهمل ما لا درجة له، وعند التساوي الأحدث أولاً (ترتيب الإدخال). */
export function weakSpot(results: Scored[], below = 70): WeakSpot | null {
  let worst: WeakSpot | null = null;
  for (const r of results) {
    if (!r.total) continue;
    const percent = Math.round((r.score / r.total) * 100);
    if (percent >= below || (worst && percent >= worst.percent)) continue;
    worst = { quizId: r.quizId, title: r.title, percent, itemIds: r.itemIds };
  }
  return worst;
}
