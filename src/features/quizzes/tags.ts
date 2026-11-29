import type { Quiz } from '../../data/types';
import type { Key } from '../../lib/i18n';

/** اسم نوع الاختبار في القوائم ورأس صفحته. */
export const quizTypeKey = (quiz: Quiz): Key => (quiz.mode === 'practice' ? 'modePractice' : quiz.mode === 'assignment' ? 'modeAssignment'
  : quiz.kind === 'pdf' ? 'pdf' : quiz.duration ? 'timedTag' : 'modeExam');
