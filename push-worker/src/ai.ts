/**
 * مساعد الدراسة: يمر عبر هذا الخادم لأن المفتاح (إن وُجد) لا يكون في الواجهة،
 * ولأن الرصيد المجاني اليومي محدود فيُقسم بين الطلاب ويُحد إجمالاً.
 */
export interface AiBinding { run(model: string, input: unknown): Promise<unknown> }
export type Turn = { role: 'user' | 'assistant'; content: string };

/** لا يفكر قبل الجواب فيأتي سريعاً، والعربية من لغاته الرسمية. يُبدَّل من المتغير AI_MODEL. */
export const MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
/** أسئلة الطالب في اليوم، وإجمالي الطلاب في اليوم؛ كلاهما يُعدَّل من vars دون تعديل الكود. */
/** إن أعاد النموذج الأساسي جواباً فارغاً (أو رفضه) يُجرَّب هذا مرة واحدة. */
export const FALLBACK = '@cf/google/gemma-4-26b-a4b-it';
export const PER_USER = 15;
export const TOTAL = 100;
const QUESTION = 1000, CONTEXT = 12000, TURN = 1500, TURNS = 6, ANSWER = 1000;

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
    'The CONTEXT below comes from the app itself: the student\'s subjects, tasks, lectures, and the page they are on (a lecture and its file text, a quiz question, a note). Rely on it and quote it; it is real data, not an example. If the context does not contain the answer and you are not sure, say so instead of guessing.',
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

/** نص قطعة واحدة من بث النموذج (response أو choices[].delta). */
export function chunkText(data: unknown): string {
  const r = (data ?? {}) as { response?: unknown; choices?: { delta?: { content?: unknown } }[] };
  const text = typeof r.response === 'string' ? r.response : r.choices?.[0]?.delta?.content;
  return typeof text === 'string' ? text : '';
}

/** يستدعي النموذج؛ إن رفض خيار إيقاف التفكير (طراز لا يعرفه) يعيد المحاولة بدونه. */
export async function call(ai: AiBinding, model: string, ask: NonNullable<ReturnType<typeof cleanAsk>>, stream: boolean): Promise<unknown> {
  const input = { messages: messages(ask), max_tokens: ANSWER, temperature: 0.3, ...(stream ? { stream: true } : {}) };
  try { return await ai.run(model, { ...input, chat_template_kwargs: { enable_thinking: false } }); } catch { return ai.run(model, input); }
}

export async function run(ai: AiBinding, model: string, ask: NonNullable<ReturnType<typeof cleanAsk>>): Promise<string> {
  return textOf(await call(ai, model, ask, false));
}

const line = (v: unknown) => new TextEncoder().encode(`data: ${JSON.stringify(v)}\n\n`);

/**
 * يحوّل بث النموذج إلى أحداث بسيطة {t} ثم {done,left} أو {error}، فيرى الطالب الجواب وهو يُكتب.
 * finish يُستدعى مرة واحدة بالنص الكامل (يعيد الخصم إن كان فارغاً) ويعيد ما يُرسل في الحدث الأخير.
 */
export function relay(source: unknown, finish: (text: string) => Promise<{ error: string } | { left: number; late?: string }>): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    async start(out) {
      let all = '';
      const push = (t: string) => { if (t) { all += t; out.enqueue(line({ t })); } };
      try {
        if (source && typeof (source as ReadableStream).getReader === 'function') {
          const reader = (source as ReadableStream<Uint8Array>).getReader();
          const decoder = new TextDecoder();
          let rest = '';
          const eat = (row: string) => {
            const body = row.startsWith('data:') ? row.slice(5).trim() : '';
            if (!body || body === '[DONE]') return;
            try { push(chunkText(JSON.parse(body))); } catch { /* سطر ناقص */ }
          };
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            rest += decoder.decode(value, { stream: true });
            const rows = rest.split('\n');
            rest = rows.pop() ?? '';
            rows.forEach(eat);
          }
          eat(rest.trim());
        } else push(textOf(source));
      } catch (e) { console.error(e); }
      const end = await finish(all.trim());
      // جواب جاء متأخراً من النموذج الاحتياطي: يُكتب كاملاً ثم يُختم.
      if ('late' in end && end.late) { push(end.late); delete end.late; }
      out.enqueue(line({ done: true, ...end }));
      out.close();
    },
  });
}
