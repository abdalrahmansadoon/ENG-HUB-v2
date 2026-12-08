import { pushUrl } from './config';

/** مساعد الدراسة: يمر عبر خادم الإشعارات نفسه (المفتاح والحدود هناك، لا في الواجهة). */
export type AiCode = 'limit' | 'busy' | 'off' | 'member' | 'model' | 'auth' | 'question' | 'network' | 'disabled' | 'vision';
export class AiError extends Error {
  constructor(readonly code: AiCode, readonly limit?: number, readonly notice = '') { super(`ai ${code}`); }
}
export interface Turn { role: 'user' | 'assistant'; content: string }
export interface AiRequest { question: string; context?: string; history?: Turn[]; lang: 'ar' | 'en'; model?: string; images?: string[] }

/** يعمل حين يكون عنوان الخادم مضبوطاً؛ الوضع التجريبي بلا خادم فلا يظهر. */
export const aiConfigured = pushUrl !== '';

const CODES: Record<number, AiCode> = { 400: 'question', 401: 'auth', 403: 'member', 429: 'limit', 501: 'off', 502: 'model', 503: 'busy' };

/**
 * يسأل المساعد ويستقبل الجواب بثاً: onText يُستدعى بالنص المتراكم كلما وصلت قطعة.
 * الخادم القديم (بلا بث) يعيد JSON فيعمل كما كان.
 */
export async function askAi(token: string, request: AiRequest, fetcher: typeof fetch = fetch, onText?: (text: string) => void, signal?: AbortSignal): Promise<{ answer: string; left: number; model: string }> {
  let response: Response;
  try {
    response = await fetcher(`${pushUrl}/ask`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...request, stream: true }), signal });
  } catch { throw new AiError('network'); }
  if (response.ok && response.headers.get('content-type')?.includes('text/event-stream') && response.body) {
    let answer = '', left = 0, failed = false, model = request.model ?? '';
    const eat = (row: string) => {
      if (!row.startsWith('data:')) return;
      try {
        const e = JSON.parse(row.slice(5)) as { t?: string; done?: boolean; left?: number; error?: string; model?: string };
        if (e.t) { answer += e.t; onText?.(answer); }
        if (e.done) { left = e.left ?? 0; failed = Boolean(e.error); if (e.model) model = e.model; }
      } catch { /* سطر ناقص */ }
    };
    try {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let rest = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        rest += decoder.decode(value, { stream: true });
        const rows = rest.split('\n');
        rest = rows.pop() ?? '';
        rows.forEach(eat);
      }
      eat(rest.trim());
    } catch { throw new AiError(answer ? 'model' : 'network'); }
    if (failed || !answer.trim()) throw new AiError('model');
    return { answer: answer.trim(), left, model };
  }
  const body = (await response.json().catch(() => ({}))) as { answer?: string; left?: number; limit?: number; model?: string; error?: string; notice?: string };
  // 403 يعني عضواً غير مقبول أو ميزة أوقفتها الإدارة؛ نص الخطأ يفرق.
  if (!response.ok) throw new AiError(body.error === 'disabled' ? 'disabled' : body.error === 'vision' ? 'vision' : (CODES[response.status] ?? 'model'), body.limit, body.notice);
  if (!body.answer) throw new AiError('model');
  onText?.(body.answer);
  return { answer: body.answer, left: body.left ?? 0, model: body.model ?? request.model ?? '' };
}

/** سياق من أجزاء اختيارية، يُقص قبل الإرسال (الخادم يقص أيضاً). */
export const joinContext = (parts: (string | false | null | undefined)[], max = 11000) => parts.filter(Boolean).join('\n').slice(0, max);

export const aiMessage = (e: unknown): string => (e instanceof AiError ? `ai_${e.code}` : 'ai_model');
