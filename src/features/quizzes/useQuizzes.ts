import { useMemo } from 'react';
import { useCollection, useSession } from '../../data/context';
import type { Quiz } from '../../data/types';

/** الاختبارات التي يراها العضو: المنشورة، ومعها مسودات ما يديره. */
export function useQuizzes() {
  const { can } = useSession();
  const quizzes = useCollection<Quiz>('quizzes', can('quizzes') ? {} : { where: ['published', '==', true] });
  const data = useMemo(() => quizzes.data.filter((q) => q.published || can('quizzes', q.subjectId)), [quizzes.data, can]);
  return { ...quizzes, data };
}
