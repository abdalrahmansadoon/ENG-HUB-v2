/**
 * مساعد الدراسة: يمر عبر هذا الخادم لأن المفتاح (إن وُجد) لا يكون في الواجهة،
 * ولأن الرصيد المجاني اليومي محدود فيُقسم بين الطلاب ويُحد إجمالاً.
 */
export interface AiBinding { run(model: string, input: unknown): Promise<unknown> }
export type Turn = { role: 'user' | 'assistant'; content: string };

export const MODEL = '@cf/google/gemma-4-26b-a4b-it';
/** أسئلة الطالب في اليوم، وإجمالي الطلاب في اليوم؛ كلاهما يُعدَّل من vars دون تعديل الكود. */
export const PER_USER = 15;
export const TOTAL = 300;
const QUESTION = 1000, CONTEXT = 6000, TURN = 1500, TURNS = 6, ANSWER = 700;

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** الطلب كما يصل من الواجهة، بعد قص الأطوال وإسقاط ما ليس نصاً. */
export function cleanAsk(body: Record<string, unknown>): { question: string; context: string; history: Turn[]; lang: 'ar' | 'en' } | null {
  const question = clip(body.question, QUESTION);
  if (!question) return null;
  const history = (Array.isArray(body.history) ? body.history : []).slice(-TURNS).flatMap((t: unknown): Turn[] => {
    const { role, content } = (t ?? {}) as Record<string, unknown>;
    const text = clip(content, TURN);
    return (role === 'user' || role === 'assistant') && text ? [{ role, content: text }] : [];
  });
  return { question, context: clip(body.context, CONTEXT), history, lang: body.lang === 'en' ? 'en' : 'ar' };
}

export function messages(ask: NonNullable<ReturnType<typeof cleanAsk>>): { role: string; content: string }[] {
  const language = ask.lang === 'en' ? 'English' : 'Arabic (Egyptian students; use clear Modern Standard Arabic, keep technical terms and equations in English/LaTeX as in the course)';
  const system = [
    'You are the study assistant of ENG HUB, a study app for first-year (preparatory) engineering students at Cairo University.',
    `Answer in ${language}. Be accurate, short, and step by step; explain the idea before the result.`,
    'Use the CONTEXT below (a lecture, a quiz question, a note) when it is relevant. If the context does not contain the answer and you are not sure, say so instead of guessing.',
    'Do not give the final answer to a graded quiz that is still open; guide the student instead. Refuse anything unrelated to studying.',
    ask.context ? `CONTEXT:\n${ask.context}` : 'CONTEXT: none',
  ].join('\n');
  return [{ role: 'system', content: system }, ...ask.history, { role: 'user', content: ask.question }];
}

/** الرد النصي من أي شكل يعيده Workers AI (response أو choices). */
export function textOf(result: unknown): string {
  const r = (result ?? {}) as { response?: unknown; choices?: { message?: { content?: unknown } }[] };
  const text = typeof r.response === 'string' ? r.response : r.choices?.[0]?.message?.content;
  return typeof text === 'string' ? text.trim() : '';
}

export async function run(ai: AiBinding, model: string, ask: NonNullable<ReturnType<typeof cleanAsk>>): Promise<string> {
  return textOf(await ai.run(model, { messages: messages(ask), max_tokens: ANSWER, temperature: 0.3 }));
}
