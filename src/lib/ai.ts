import { pushUrl } from './config';

/** مساعد الدراسة: يمر عبر خادم الإشعارات نفسه (المفتاح والحدود هناك، لا في الواجهة). */
export type AiCode = 'limit' | 'busy' | 'off' | 'member' | 'model' | 'auth' | 'question' | 'network';
export class AiError extends Error {
  constructor(readonly code: AiCode, readonly limit?: number) { super(`ai ${code}`); }
}
export interface Turn { role: 'user' | 'assistant'; content: string }
export interface AiRequest { question: string; context?: string; history?: Turn[]; lang: 'ar' | 'en' }

/** يعمل حين يكون عنوان الخادم مضبوطاً؛ الوضع التجريبي بلا خادم فلا يظهر. */
export const aiConfigured = pushUrl !== '';

const CODES: Record<number, AiCode> = { 400: 'question', 401: 'auth', 403: 'member', 429: 'limit', 501: 'off', 502: 'model', 503: 'busy' };

export async function askAi(token: string, request: AiRequest, fetcher: typeof fetch = fetch): Promise<{ answer: string; left: number }> {
  let response: Response;
  try {
    response = await fetcher(`${pushUrl}/ask`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(request) });
  } catch { throw new AiError('network'); }
  const body = (await response.json().catch(() => ({}))) as { answer?: string; left?: number; limit?: number };
  if (!response.ok) throw new AiError(CODES[response.status] ?? 'model', body.limit);
  if (!body.answer) throw new AiError('model');
  return { answer: body.answer, left: body.left ?? 0 };
}

/** سياق من أجزاء اختيارية، يُقص قبل الإرسال (الخادم يقص أيضاً). */
export const joinContext = (parts: (string | false | null | undefined)[], max = 5500) => parts.filter(Boolean).join('\n').slice(0, max);

export const aiMessage = (e: unknown): string => (e instanceof AiError ? `ai_${e.code}` : 'ai_model');
