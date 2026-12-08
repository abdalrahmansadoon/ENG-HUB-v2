/**
 * مساعد الدراسة: يمر عبر هذا الخادم لأن المفتاح (إن وُجد) لا يكون في الواجهة،
 * ولأن الرصيد المجاني اليومي محدود فيُقسم بين الطلاب ويُحد إجمالاً.
 */
export interface AiBinding { run(model: string, input: unknown): Promise<unknown> }
export type Turn = { role: 'user' | 'assistant'; content: string };

/**
 * النماذج التي يختار منها الطالب بمفتاحها، فلا يُقبل اسم نموذج من الواجهة (التكلفة بيد الخادم).
 * weight = كم نقطة يخصم السؤال من رصيد الطالب والإجمالي اليومي؛ النقطة نحو 35 «neuron» من الرصيد المجاني (10000 يومياً).
 */
export const MODELS: Record<string, { id: string; weight: number; vision?: boolean }> = {
  fast: { id: '@cf/google/gemma-4-26b-a4b-it', weight: 1, vision: true },
  qwen: { id: '@cf/qwen/qwen3-30b-a3b-fp8', weight: 1 },
  balanced: { id: '@cf/meta/llama-4-scout-17b-16e-instruct', weight: 3, vision: true },
  strong: { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', weight: 5 },
};
export const DEFAULT_MODEL = 'balanced';
/** إن أعاد النموذج المختار جواباً فارغاً (أو رفضه) يُجرَّب هذا مرة واحدة. */
export const FALLBACK = MODELS.fast.id;
/** نقاط الطالب في اليوم، وإجمالي الطلاب في اليوم؛ كلاهما يُعدَّل من vars دون تعديل الكود. */
export const PER_USER = 40;
export const TOTAL = 280;

/** ما تضبطه الإدارة في settings/ai؛ غيابه (أو قواعد قديمة تمنع قراءته) يعني الافتراضي: كل شيء مفعّل. */
export interface AiConfig { enabled: boolean; models: string[] | null; perUser?: number; total?: number; notice: string }
export function readConfig(doc: Record<string, unknown> | null): AiConfig {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
  const models = Array.isArray(doc?.models) ? doc.models.filter((m): m is string => typeof m === 'string' && Object.hasOwn(MODELS, m)) : null;
  return { enabled: doc?.enabled !== false, models, perUser: n(doc?.perUser), total: n(doc?.total), notice: typeof doc?.notice === 'string' ? doc.notice.slice(0, 200) : '' };
}

/** النموذج المطلوب إن سمحت به الإدارة، وإلا أول مسموح (الافتراضي أولاً)؛ null إن أُغلقت كلها. */
export function allowed(want: ReturnType<typeof pick>, models: string[] | null): ReturnType<typeof pick> | null {
  if (!models) return want;
  if (want.key && models.includes(want.key)) return want;
  const key = models.includes(DEFAULT_MODEL) ? DEFAULT_MODEL : Object.keys(MODELS).find((k) => models.includes(k));
  return key ? { key, ...MODELS[key] } : null;
}

/** مفتاح الطلب إن كان معروفاً؛ وإلا المتغير AI_MODEL (مفتاح أو اسم كامل)؛ وإلا الافتراضي. */
export function pick(key: unknown, fromEnv?: string): { key: string; id: string; weight: number } {
  const known = (k: unknown) => (typeof k === 'string' && Object.hasOwn(MODELS, k) ? k : '');
  const k = known(key) || known(fromEnv) || Object.keys(MODELS).find((x) => MODELS[x].id === fromEnv) || '';
  if (k) return { key: k, ...MODELS[k] };
  return fromEnv ? { key: '', id: fromEnv, weight: MODELS[DEFAULT_MODEL].weight } : { key: DEFAULT_MODEL, ...MODELS[DEFAULT_MODEL] };
}
/** المحادثة كلها تُرسل مع كل سؤال ليكملها أي نموذج يختاره الطالب؛ الأقدم يُقص إن زاد الحجم. */
const QUESTION = 1000, CONTEXT = 12000, TURN = 4000, TURNS = 30, HISTORY = 24000, ANSWER = 1000;

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** الطلب كما يصل من الواجهة، بعد قص الأطوال وإسقاط ما ليس نصاً. */
/** صور السؤال: data URL لصور مصغّرة من الواجهة (حتى صورتين)، وما سواها يسقط. */
const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const IMAGES = 2, IMAGE_CHARS = 600_000;
export const cleanImages = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length <= IMAGE_CHARS && IMAGE.test(x)).slice(0, IMAGES) : []);

export function cleanAsk(body: Record<string, unknown>): { question: string; context: string; history: Turn[]; lang: 'ar' | 'en'; images: string[] } | null {
  const question = clip(body.question, QUESTION);
  if (!question) return null;
  let history = (Array.isArray(body.history) ? body.history : []).slice(-TURNS).flatMap((t: unknown): Turn[] => {
    const { role, content } = (t ?? {}) as Record<string, unknown>;
    const text = clip(content, TURN);
    return (role === 'user' || role === 'assistant') && text ? [{ role, content: text }] : [];
  });
  let size = 0, from = history.length;
  while (from > 0 && size + history[from - 1].content.length <= HISTORY) size += history[--from].content.length;
  history = history.slice(from);
  // المحادثة تبدأ بسؤال لا بجواب مقطوع.
  while (history[0]?.role === 'assistant') history.shift();
  return { question, context: clip(body.context, CONTEXT), history, lang: body.lang === 'en' ? 'en' : 'ar', images: cleanImages(body.images) };
}

export function messages(ask: NonNullable<ReturnType<typeof cleanAsk>>): { role: string; content: string | { type: string; text?: string; image_url?: { url: string } }[] }[] {
  const language = ask.lang === 'en' ? 'English' : 'Arabic (Egyptian students; use clear Modern Standard Arabic, keep technical terms and equations in English/LaTeX as in the course)';
  const system = [
    'You are Nibras (نبراس, "the lamp that lights the way"), the study companion built into ENG HUB, a study app for first-year (preparatory) engineering students at Cairo University. If asked who you are, say you are Nibras.',
    `Answer in ${language}. Be accurate, short, and step by step; explain the idea before the result.`,
    'The CONTEXT below comes from the app itself: the student\'s subjects, tasks, lectures, and the page they are on (a lecture and its file text, a quiz question, a note). Rely on it and quote it; it is real data, not an example. If the context does not contain the answer and you are not sure, say so instead of guessing.',
    'Do not give the final answer to a graded quiz that is still open; guide the student instead. Refuse anything unrelated to studying.',
    'The student may attach an image (a problem, a diagram, notes): read it carefully, say what you see when it is unclear, and solve step by step. Attached file text appears in the CONTEXT.',
    ask.context ? `CONTEXT:\n${ask.context}` : 'CONTEXT: none',
  ].join('\n');
  // الصورة تصحب السؤال الحالي وحده؛ ما قبله نص فقط.
  const last = ask.images.length ? [{ type: 'text', text: ask.question }, ...ask.images.map((url) => ({ type: 'image_url', image_url: { url } }))] : ask.question;
  return [{ role: 'system', content: system }, ...ask.history, { role: 'user', content: last }];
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
export function relay(source: unknown, finish: (text: string) => Promise<{ error: string } | { left: number; late?: string; model?: string }>): ReadableStream<Uint8Array> {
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
