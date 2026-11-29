import { spokenName } from '../src/lib/math';
import { describe, expect, it } from 'vitest';
import type { Attempt, Question, Quiz } from '../src/data/types';
import * as q from '../src/lib/quiz';

const question = (extra: Partial<Question> = {}): Question => ({ text: 's', imageUrl: '', options: ['a', 'b', 'c'], ...extra });
const quiz = (extra: Partial<Quiz> = {}): Quiz =>
  ({ id: 'q', title: 't', subjectId: '', kind: 'mcq', pdfUrl: '', questions: [], published: true, createdAt: 0, ...extra });
const attempt = (extra: Partial<Attempt> = {}): Attempt => ({ id: 'u', name: 'n', answers: [], ...extra });

describe('التصحيح الآلي', () => {
  it('يصحح الاختيار الواحد والمتعدد دون درجة جزئية', () => {
    expect(q.autoMark(question(), 1, 1)).toBe(1);
    expect(q.autoMark(question({ marks: 3 }), 0, 1)).toBe(0);
    const multi = question({ type: 'multi', marks: 2 });
    const mask = q.toggle(q.toggle(-1, 0), 2) as number;
    expect([q.picked(mask, 0), q.picked(mask, 1), q.picked(mask, 2)]).toEqual([true, false, true]);
    expect(q.autoMark(multi, mask, 5)).toBe(2);
    expect(q.autoMark(multi, 1, 5)).toBe(0);
    expect(q.toggle(q.toggle(-1, 1), 1)).toBe(-1);
  });
  it('يقبل صور الكتابة المختلفة في الإجابة القصيرة', () => {
    const short = question({ type: 'short' });
    expect(q.autoMark(short, ' إجابةٌ  صحيحة. ', 'اجابه صحيحه\nnewton')).toBe(1);
    expect(q.autoMark(short, 'NEWTON', 'اجابه صحيحه|Newton')).toBe(1);
    expect(q.autoMark(short, 'جول', 'نيوتن')).toBe(0);
    expect(q.autoMark(short, '  ', 'نيوتن')).toBe(0);
    // -1 قيمة البداية في المحاولة المؤقتة وليست إجابة.
    expect(q.autoMark(question({ type: 'numeric' }), -1, '-1')).toBe(0);
    expect([q.fitAnswer(short, -1), q.fitAnswer(question(), ''), q.fitAnswer(question(), 2)]).toEqual(['', -1, 2]);
  });
  it('يقرأ الأرقام العربية والكسور وهامش الخطأ', () => {
    expect(q.parseNumber('٩٫٨١')).toBe(9.81);
    expect(q.parseNumber('9,81')).toBe(9.81);
    expect(q.parseNumber('−3/4')).toBe(-0.75);
    expect(q.parseNumber('1/0')).toBeNaN();
    expect(q.parseNumber('12abc')).toBeNaN();
    expect(q.parseNumber('')).toBeNaN();
    const numeric = question({ type: 'numeric' });
    expect(q.autoMark(numeric, '9.8', '9.81', 0.02)).toBe(1);
    expect(q.autoMark(numeric, '9.7', '9.81', 0.02)).toBe(0);
    expect(q.autoMark(numeric, '0.75', '3/4')).toBe(1);
  });
  it('الأسئلة المقالية والملفات تنتظر المشرف، والفارغة صفر', () => {
    const long = question({ type: 'long' });
    expect(q.autoMark(long, 'شرح', undefined)).toBeNull();
    expect(q.autoMark(long, '', undefined)).toBe(0);
    expect(q.autoMark(question({ type: 'file' }), '', undefined, 0, true)).toBeNull();
  });
  it('يجمع الدرجات ويقدم تصحيح المشرف', () => {
    const questions = [question({ marks: 2 }), question({ type: 'long', marks: 5 })];
    const sent = attempt({ answers: [1, 'شرح'], submittedAt: 1 });
    const key = { id: 'key', answers: [1, ''] };
    expect(q.gradeAttempt(questions, sent, key)).toEqual({ marks: [2, null], pending: 1, earned: 2 });
    expect(q.resultOf(quiz({ questions }), questions, sent, key)).toBeNull();
    const graded = { ...sent, grade: { marks: [2, 3.5], earned: 5.5, note: '', by: 'a' } };
    expect(q.resultOf(quiz({ questions }), questions, graded, null)).toEqual({ earned: 5.5, total: 7 });
    expect(q.passed(quiz({ pass: 50 }), { earned: 3.5, total: 7 })).toBe(true);
    expect(q.passed(quiz({ pass: 80 }), { earned: 3.5, total: 7 })).toBe(false);
    expect(q.passed(quiz(), { earned: 0, total: 7 })).toBeNull();
    expect(q.bestOf([{ earned: 1, total: 2 }, { earned: 2, total: 2 }])?.earned).toBe(2);
  });
});

describe('وقت الاختبار', () => {
  const minute = 60_000;
  it('نافذة الفتح والإغلاق', () => {
    const timed = quiz({ opensAt: 100, closesAt: 200 });
    expect([q.windowState(timed, 99), q.windowState(timed, 150), q.windowState(timed, 201)]).toEqual(['soon', 'open', 'closed']);
    expect(q.windowState(quiz(), 5)).toBe('open');
  });
  it('الموعد الأخير هو الأسبق من المدة والإغلاق، وبعد المهلة تنتهي المحاولة', () => {
    const timed = quiz({ duration: 10, closesAt: 8 * minute });
    const started = attempt({ startedAt: 0 });
    expect(q.deadlineOf(timed, started)).toBe(8 * minute);
    expect(q.deadlineOf(quiz({ duration: 10 }), started)).toBe(10 * minute);
    expect(q.isFinished(timed, started, 8 * minute + q.GRACE)).toBe(false);
    expect(q.isFinished(timed, started, 8 * minute + q.GRACE + 1)).toBe(true);
    expect(q.isFinished(quiz(), attempt({ submittedAt: 5 }), 6)).toBe(true);
  });
  it('مفتاح الإجابة يُقرأ حسب الإعداد', () => {
    const sent = attempt({ submittedAt: 1 });
    expect(q.keyOpen(quiz(), undefined, 10)).toBe(false);
    expect(q.keyOpen(quiz(), sent, 10)).toBe(true);
    expect(q.keyOpen(quiz({ reveal: 'never' }), sent, 10)).toBe(false);
    const end = quiz({ reveal: 'end', closesAt: 10 * minute });
    expect(q.keyOpen(end, sent, 10 * minute)).toBe(false);
    expect(q.keyOpen(end, sent, 15 * minute)).toBe(true);
    expect(q.keyOpen(quiz({ duration: 1 }), attempt({ startedAt: 0 }), 2 * minute)).toBe(false);
    expect(q.keyOpen(quiz({ duration: 1 }), attempt({ startedAt: 0 }), 5 * minute)).toBe(true);
  });
  it('الترتيب العشوائي ثابت للبذرة نفسها ويحفظ كل الأسئلة', () => {
    const a = q.shuffledOrder(12, 'sara:q1:1');
    expect(a).toEqual(q.shuffledOrder(12, 'sara:q1:1'));
    expect(a).not.toEqual(q.shuffledOrder(12, 'omar:q1:1'));
    expect([...a].sort((x, y) => x - y)).toEqual(Array.from({ length: 12 }, (_, i) => i));
  });
  it('معرف المحاولة والعداد', () => {
    expect([q.attemptId('u', 1), q.attemptId('u', 3)]).toEqual(['u', 'u_3']);
    expect([q.countdown(270_000), q.countdown(3_909_000), q.countdown(-5)]).toEqual(['04:30', '1:05:09', '00:00']);
  });
});

describe('spoken name of options', () => {
  it('names math-only options and leaves plain text alone', () => {
    expect(spokenName('غير موجودة')).toBeUndefined();
    expect(spokenName('$0$')).toBe('0');
    expect(spokenName('الدالة $\\sin{x}$')).toBe('الدالة sin x');
  });
});
