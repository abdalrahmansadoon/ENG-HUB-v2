import type { Answer, AnswerKey, Attempt, Question, QuestionType, Quiz } from '../data/types';

/** مهلة بعد انتهاء الوقت يقبل فيها الخادم الإجابات المرسلة (تطابق firestore.rules). */
export const GRACE = 90_000;
export const MAX_FILES = 10;
export const MAX_ATTEMPTS = 10;

export const typeOf = (q: Question): QuestionType => q.type ?? 'single';
export const marksOf = (q: Question) => q.marks ?? 1;
export const isText = (type: QuestionType) => type === 'short' || type === 'long' || type === 'numeric' || type === 'file';
/** أسئلة لا يصححها إلا المشرف. */
export const isManual = (type: QuestionType) => type === 'long' || type === 'file';
export const blankAnswer = (q: Question): Answer => (isText(typeOf(q)) ? '' : -1);
/** سؤال «عدة اختيارات» يحفظ المحدد في قناع بتات. */
/** يلائم قيمة محفوظة مع نوع سؤالها. */
export const fitAnswer = (q: Question, answer: Answer | undefined): Answer =>
  (answer !== undefined && (typeof answer === 'string') === isText(typeOf(q)) ? answer : blankAnswer(q));
export const picked = (mask: Answer, option: number) => typeof mask === 'number' && mask > 0 && (mask & (1 << option)) !== 0;
export const toggle = (mask: Answer, option: number) => (Math.max(typeof mask === 'number' ? mask : 0, 0) ^ (1 << option)) || -1;

export function isAnswered(q: Question, answer: Answer, hasFile = false) {
  const type = typeOf(q);
  // الأسئلة النصية إجابتها نص دائماً: الرقم -1 قيمة البداية قبل معرفة نوع السؤال.
  if (isText(type)) return (isManual(type) && hasFile) || (typeof answer === 'string' && answer.trim() !== '');
  return typeof answer === 'number' && (type === 'multi' ? answer > 0 : answer >= 0);
}

const latinDigits = (text: string) => text.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** يوحّد كتابة الإجابة القصيرة: الحالة والمسافات والتشكيل وصور الألف والياء والتاء المربوطة والأرقام. */
export const normalizeText = (text: string) => latinDigits(text.normalize('NFKC').toLowerCase())
  .replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/٫/g, '.').replace(/\s+/g, ' ').trim().replace(/[.،؛]+$/, '').trim();

/** رقم عشري أو كسر مثل 3/4. الفاصلة تقبل مكان النقطة العشرية. */
export function parseNumber(text: string): number {
  let value = latinDigits(text).replace(/٫/g, '.').replace(/−/g, '-').replace(/\s+/g, '');
  if (!value.includes('.')) value = value.replace(',', '.');
  const one = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
  const [top, bottom, extra] = value.split('/');
  if (!one.test(top) || extra !== undefined || (bottom !== undefined && !one.test(bottom))) return NaN;
  const result = Number(top) / (bottom === undefined ? 1 : Number(bottom));
  return Number.isFinite(result) ? result : NaN;
}

export const accepted = (key: Answer) => String(key).split(/[\n|]/).map(normalizeText).filter(Boolean);

/** درجة السؤال آلياً، أو null إن كان يحتاج المشرف. */
export function autoMark(q: Question, answer: Answer, key: Answer | undefined, tolerance = 0, hasFile = false): number | null {
  if (!isAnswered(q, answer, hasFile)) return 0;
  const type = typeOf(q);
  if (isManual(type) || key === undefined) return null;
  let right: boolean;
  if (type === 'short') right = accepted(key).includes(normalizeText(String(answer)));
  else if (type === 'numeric') {
    const [given, wanted] = [parseNumber(String(answer)), parseNumber(String(key))];
    right = Math.abs(given - wanted) <= Math.abs(tolerance) + Math.abs(wanted) * 1e-9;
  } else right = answer === key;
  return right ? marksOf(q) : 0;
}

export const round = (n: number) => Math.round(n * 100) / 100;

export interface Graded {
  /** null: ينتظر التصحيح أو لم يُتح مفتاحه */
  marks: (number | null)[];
  earned: number; pending: number;
}

/** تصحيح المشرف يسبق التصحيح الآلي. */
export function gradeAttempt(questions: Question[], attempt: Attempt, key?: AnswerKey | null): Graded {
  const grade = attempt.grade;
  const marks = questions.map((q, i) => {
    if (grade) return grade.marks[i] ?? 0;
    return autoMark(q, attempt.answers[i] ?? blankAnswer(q), key?.answers[i], key?.tolerance?.[i], attempt.slots?.includes(i));
  });
  return {
    marks, pending: marks.filter((m) => m === null).length,
    earned: grade ? grade.earned : round(marks.reduce<number>((n, m) => n + (m ?? 0), 0)),
  };
}

export const totalOf = (quiz: Quiz, questions: Question[] = quiz.questions) =>
  quiz.total ?? (questions.length ? round(questions.reduce((n, q) => n + marksOf(q), 0)) : quiz.count ?? 0);

export interface Result { earned: number; total: number }
/** نتيجة المحاولة النهائية، أو null ما دامت غير معروفة. */
export function resultOf(quiz: Quiz, questions: Question[], attempt: Attempt, key?: AnswerKey | null): Result | null {
  const total = totalOf(quiz, questions);
  if (attempt.grade) return { earned: attempt.grade.earned, total };
  if (!key || !questions.length) return null;
  const graded = gradeAttempt(questions, attempt, key);
  return graded.pending ? null : { earned: graded.earned, total };
}
export const bestOf = <T extends Result>(results: T[]) =>
  results.reduce<T | null>((best, r) => (!best || r.earned > best.earned ? r : best), null);
export const passed = (quiz: Quiz, r: Result) => (quiz.pass && r.total ? (r.earned / r.total) * 100 >= quiz.pass - 1e-9 : null);

/* ——— الوقت ——— */
export const allowed = (quiz: Quiz) => Math.max(1, quiz.attempts ?? 1);
export const attemptId = (uid: string, n: number) => (n === 1 ? uid : `${uid}_${n}`);

export type WindowState = 'soon' | 'open' | 'closed';
export function windowState(quiz: Quiz, now: number): WindowState {
  if (quiz.opensAt && now < quiz.opensAt) return 'soon';
  return quiz.closesAt && now > quiz.closesAt ? 'closed' : 'open';
}

/** نهاية وقت محاولة مؤقتة: مدتها، أو موعد الإغلاق إن سبقها. */
export function deadlineOf(quiz: Quiz, attempt: Pick<Attempt, 'startedAt'>) {
  const end = quiz.duration ? (attempt.startedAt ?? 0) + quiz.duration * 60_000 : Infinity;
  return quiz.closesAt ? Math.min(end, quiz.closesAt) : end;
}
/** محاولة انتهت: سُلّمت، أو مضى وقتها ومهلته. */
export const isFinished = (quiz: Quiz, attempt: Attempt, now: number) =>
  Boolean(attempt.submittedAt) || (Boolean(quiz.duration) && now > deadlineOf(quiz, attempt) + GRACE);

/**
 * هل تسمح القواعد الآن بقراءة مفتاح الإجابة؟ نتأخر نصف دقيقة عن الحد
 * لأن رفض القراءة بفارق ساعة الجهاز يوقف الاستماع.
 */
export function keyOpen(quiz: Quiz, first: Attempt | undefined, now: number) {
  const reveal = quiz.reveal ?? 'submit';
  if (!first || reveal === 'never') return false;
  const margin = GRACE + 30_000;
  const done = Boolean(first.submittedAt) || (Boolean(quiz.duration) && now > deadlineOf(quiz, first) + margin);
  return done && (reveal === 'submit' || (Boolean(quiz.closesAt) && now > quiz.closesAt! + margin));
}

/** ترتيب ثابت للأسئلة لكل طالب ومحاولة. الإجابات تُحفظ بالترتيب الأصلي. */
export function shuffledOrder(count: number, seed: string): number[] {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** "1:05:09" أو "04:30" */
export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

export interface MistakeCard { id: string; front: string; back: string; tags: string[] }

/**
 * بطاقات من الأسئلة التي أخطأ فيها الطالب (درجتها صفر والمفتاح متاح).
 * الاختيار من متعدد يُكتب جواباً نصياً؛ الأسئلة اليدوية (مقالي/ملف) تُستبعد.
 */
export function mistakeCards(quizId: string, questions: Question[], marks: (number | null)[], key: AnswerKey, options: (q: Question) => string[]): MistakeCard[] {
  const out: MistakeCard[] = [];
  questions.forEach((q, n) => {
    const right = key.answers[n];
    if (marks[n] !== 0 || right === undefined || isManual(typeOf(q))) return;
    const opts = options(q);
    let answer: string;
    if (typeOf(q) === 'multi') answer = opts.filter((_, i) => picked(right, i)).join(' + ');
    else if (isText(typeOf(q))) answer = String(right).split(/[\n|]/)[0].trim();
    else answer = opts[Number(right)] ?? '';
    if (!answer.trim()) return;
    const why = key.explanations?.[n];
    out.push({
      id: `m-${quizId}-${n}`,
      front: opts.length && !isText(typeOf(q)) ? `${q.text}\n\n${opts.map((o, i) => `${i + 1}) ${o}`).join('\n')}` : q.text,
      back: why ? `${answer}\n\n${why}` : answer,
      tags: q.tags?.slice(0, 5) ?? [],
    });
  });
  return out;
}
