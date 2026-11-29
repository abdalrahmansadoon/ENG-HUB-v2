import { useSession } from '../../data/context';
import type { AnswerKey, Quiz, QuizPaper } from '../../data/types';
import { useDocs } from '../../data/useDocs';
import { bestOf, isFinished, keyOpen, resultOf } from '../../lib/quiz';
import { useMyAttempts, useNow } from '../quizzes/useAttempts';

export interface QuizResult { quiz: Quiz; score: number; total: number; at: number }

/**
 * أفضل درجة للعضو في كل اختبار أنهاه: من تصحيح المشرف، أو من إجاباته ومفتاح الاختبار
 * إن كان مسموحاً بقراءته. اختبارات التدريب لا تدخل.
 */
export function useQuizResults(quizzes: Quiz[]) {
  const { rules5 } = useSession();
  const now = useNow(60_000);
  const counted = quizzes.filter((q) => q.mode !== 'practice' && (q.kind === 'mcq' || rules5));
  const attempts = useMyAttempts(counted);
  const finished = (q: Quiz) => (attempts[q.id] ?? []).filter((a) => isFinished(q, a, now));
  // المفتاح (وورقة الأسئلة المحمية) لا يُطلبان إلا لمحاولة لم يصححها المشرف.
  const needs = counted.filter((q) => q.kind === 'mcq' && finished(q).some((a) => !a.grade));
  const docs = useDocs(needs.flatMap((q) => (keyOpen(q, attempts[q.id]?.[0], now)
    ? [`quizzes/${q.id}/private/key`, ...(q.guarded ? [`quizzes/${q.id}/private/paper`] : [])] : [])));
  const results: QuizResult[] = counted.flatMap((quiz) => {
    const key = docs[`quizzes/${quiz.id}/private/key`] as unknown as AnswerKey | null | undefined;
    const paper = docs[`quizzes/${quiz.id}/private/paper`] as unknown as QuizPaper | null | undefined;
    const questions = quiz.guarded ? paper?.questions ?? [] : quiz.questions;
    const scored = finished(quiz).flatMap((a) => {
      const r = resultOf(quiz, questions, a, key);
      return r ? [{ ...r, at: a.submittedAt ?? a.startedAt ?? quiz.createdAt }] : [];
    });
    const best = bestOf(scored);
    return best && best.total ? [{ quiz, score: best.earned, total: best.total, at: best.at }] : [];
  }).sort((a, b) => b.at - a.at);
  const loading = counted.some((q) => attempts[q.id] === undefined)
    || needs.some((q) => keyOpen(q, attempts[q.id]?.[0], now)
      && (docs[`quizzes/${q.id}/private/key`] === undefined || (q.guarded && docs[`quizzes/${q.id}/private/paper`] === undefined)));
  return { results, loading };
}
