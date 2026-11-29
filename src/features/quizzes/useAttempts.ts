import { useEffect, useState } from 'react';
import { useSession } from '../../data/context';
import type { Attempt, Quiz } from '../../data/types';
import { useDocs } from '../../data/useDocs';
import { allowed, attemptId } from '../../lib/quiz';

/**
 * محاولات العضو لكل اختبار بترتيبها. تُقرأ واحدة بعد الأخرى:
 * لا نسأل عن الثانية إلا إن وُجدت الأولى. undefined ما دام التحميل جارياً.
 */
export function useMyAttempts(quizzes: Quiz[]): Record<string, Attempt[] | undefined> {
  const { user, rules5 } = useSession();
  const [known, setKnown] = useState<Record<string, number>>({});
  const path = (quiz: string, n: number) => `quizzes/${quiz}/attempts/${attemptId(user.uid, n)}`;
  const limit = (quiz: Quiz) => (rules5 ? allowed(quiz) : 1);
  const docs = useDocs(quizzes.flatMap((q) => Array.from({ length: Math.min(known[q.id] ?? 1, limit(q)) }, (_, i) => path(q.id, i + 1))));

  const result: Record<string, Attempt[] | undefined> = {};
  const wanted: Record<string, number> = {};
  for (const q of quizzes) {
    const list: Attempt[] = [];
    let ready = false;
    for (let n = 1; ; n++) {
      const doc = docs[path(q.id, n)];
      // دون اتصال لا يصل تأكيد «غير موجود»: نكتفي بما في الجهاز.
      if (doc === undefined) { wanted[q.id] = n; ready = n > 1 && !navigator.onLine; break; }
      if (doc) list.push(doc as unknown as Attempt);
      if (!doc || n >= limit(q)) { ready = true; wanted[q.id] = n; break; }
    }
    result[q.id] = ready ? list : undefined;
  }
  const next = JSON.stringify(wanted);
  useEffect(() => { setKnown(JSON.parse(next) as Record<string, number>); }, [next]);
  return result;
}

/** وقت يتجدد كل `every` ملي ثانية، لعدّاد المؤقت ونوافذ الفتح والإغلاق. */
export function useNow(every = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}
