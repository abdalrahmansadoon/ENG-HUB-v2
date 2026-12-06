import type { AnswerKey, Attempt, Quiz, QuizPaper } from '../../data/types';
import { useDocs } from '../../data/useDocs';
import { attemptId, bestOf, isFinished, resultOf } from '../../lib/quiz';
import { useNow } from '../quizzes/useAttempts';
import type { QuizResult } from './useQuizResults';

const MAX_ATTEMPTS = 3;

/**
 * أفضل درجة لعضو آخر في كل اختبار: يقرؤها من يدير الأعضاء (قواعد المحاولات والمفتاح تسمح للمشرف).
 * أول ثلاث محاولات فقط لتبقى القراءات قليلة.
 */
export function useMemberQuizResults(uid: string, quizzes: Quiz[], enabled: boolean) {
  const now = useNow(60_000);
  const counted = enabled ? quizzes.filter((q) => q.mode !== 'practice') : [];
  const attemptPaths = counted.flatMap((q) => Array.from({ length: MAX_ATTEMPTS }, (_, i) => `quizzes/${q.id}/attempts/${attemptId(uid, i + 1)}`));
  const mcq = counted.filter((q) => q.kind === 'mcq');
  const keyPaths = mcq.flatMap((q) => [`quizzes/${q.id}/private/key`, ...(q.guarded ? [`quizzes/${q.id}/private/paper`] : [])]);
  const docs = useDocs([...attemptPaths, ...keyPaths]);
  const loading = [...attemptPaths, ...keyPaths].some((p) => docs[p] === undefined);
  const results: QuizResult[] = counted.flatMap((quiz) => {
    const key = docs[`quizzes/${quiz.id}/private/key`] as unknown as AnswerKey | null | undefined;
    const paper = docs[`quizzes/${quiz.id}/private/paper`] as unknown as QuizPaper | null | undefined;
    const questions = quiz.guarded ? paper?.questions ?? [] : quiz.questions;
    const scored = Array.from({ length: MAX_ATTEMPTS }, (_, i) => docs[`quizzes/${quiz.id}/attempts/${attemptId(uid, i + 1)}`] as unknown as Attempt | null | undefined)
      .flatMap((a) => {
        if (!a || !isFinished(quiz, a, now)) return [];
        const r = resultOf(quiz, questions, a, key ?? null);
        return r ? [{ ...r, at: a.submittedAt ?? a.startedAt ?? quiz.createdAt }] : [];
      });
    const best = bestOf(scored);
    return best && best.total ? [{ quiz, score: best.earned, total: best.total, at: best.at }] : [];
  }).sort((a, b) => b.at - a.at);
  return { results, loading };
}
