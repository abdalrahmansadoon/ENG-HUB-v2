import { useMemo } from 'react';
import type { AnswerKey, Attempt, Quiz, QuizPaper } from '../../data/types';
import { useDocs } from '../../data/useDocs';
import { bestOf, isFinished, keyOpen, resultOf, type Result } from '../../lib/quiz';

export interface QuizStanding {
  /** محاولات انتهت (سلّمها الطالب أو مضى وقتها) */
  finished: Attempt[];
  /** محاولة بدأت ولم تنتهِ */
  running: boolean;
  /** أفضل نتيجة معروفة، أو null إن لم تُصحَّح أو لم يُتح مفتاحها بعد */
  best: (Result & { at: number }) | null;
}

/**
 * وضع كل اختبار عند العضو: هل أنهاه وما أفضل نتيجة له.
 * المفتاح (وورقة الأسئلة المحمية) لا يُقرآن إلا حين تسمح القواعد، أي بعد التسليم، فلا قراءة زائدة.
 */
export function useStandings(quizzes: Quiz[], attempts: Record<string, Attempt[] | undefined>, now: number) {
  const finishedOf = (q: Quiz) => (attempts[q.id] ?? []).filter((a) => isFinished(q, a, now) || (Boolean(q.duration) && !a.submittedAt));
  const paths = quizzes.flatMap((q) => {
    const list = attempts[q.id] ?? [];
    if (q.kind !== 'mcq' || !finishedOf(q).length || !keyOpen(q, list[0], now)) return [];
    return [`quizzes/${q.id}/private/key`, ...(q.guarded ? [`quizzes/${q.id}/private/paper`] : [])];
  });
  const docs = useDocs(paths);
  const stamp = Object.keys(docs).sort().join();
  const loaded = Object.values(docs).filter(Boolean).length;
  return useMemo(() => {
    const out: Record<string, QuizStanding> = {};
    for (const q of quizzes) {
      const list = attempts[q.id];
      if (!list) continue;
      const finished = list.filter((a) => isFinished(q, a, now) || (Boolean(q.duration) && !a.submittedAt));
      const key = (docs[`quizzes/${q.id}/private/key`] as unknown as AnswerKey | null | undefined) ?? null;
      const paper = (docs[`quizzes/${q.id}/private/paper`] as unknown as QuizPaper | null | undefined) ?? null;
      const questions = q.guarded ? paper?.questions ?? [] : q.questions;
      const results = finished.flatMap((a) => { const r = resultOf(q, questions, a, key); return r ? [{ ...r, at: a.submittedAt ?? a.startedAt ?? 0 }] : []; });
      out[q.id] = { finished, running: list.some((a) => !a.submittedAt && !finished.includes(a)), best: bestOf(results) };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizzes, attempts, stamp, loaded, Math.floor(now / 60_000)]);
}
