import type { AiChat, AiMessage } from '../../lib/aiChats';

/**
 * أجوبة قيد الكتابة، خارج المكوّنات: من انتقل لمحادثة أخرى أو لصفحة أخرى لا يقطع الجواب،
 * فيُحفظ في السجل عند انتهائه، ويجده القارئ جارياً إن رجع إليه.
 */
export interface Run {
  chatId: string; chat: AiChat; partial: string; version: number; done: boolean;
  controller: AbortController; final?: AiChat; error?: unknown; left?: number;
}
const runs = new Map<string, Run>();
const listeners = new Set<() => void>();
const bump = (run: Run) => { run.version++; listeners.forEach((f) => f()); };

export const runOf = (chatId: string) => runs.get(chatId);
export const forgetRun = (chatId: string) => { runs.delete(chatId); listeners.forEach((f) => f()); };
export const subscribeRuns = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** رقم يتغير مع أي تقدم؛ لـ useSyncExternalStore. */
export const runsVersion = (chatId: string) => { const r = runs.get(chatId); return r ? r.version + (r.done ? 0.5 : 0) : -1; };

/** يبدأ جواباً: chat فيه السؤال الجديد في آخره. ask يستقبل إشارة الإيقاف ودالة التقدم، ويعيد الجواب والنموذج والرصيد. */
export function startRun(chat: AiChat, ask: (signal: AbortSignal, progress: (text: string) => void) => Promise<{ answer: string; model: string; left: number }>, save: (chat: AiChat) => Promise<void>, fallbackModel: string): Run {
  const run: Run = { chatId: chat.id, chat, partial: '', version: 0, done: false, controller: new AbortController() };
  runs.set(chat.id, run);
  const finish = (content: string, by: string) => {
    const answered: AiMessage = { role: 'assistant', content, model: by, at: Date.now() };
    run.final = { ...chat, messages: [...chat.messages, answered], updatedAt: answered.at };
    save(run.final).catch((e) => console.error(e));
  };
  void (async () => {
    try {
      const r = await ask(run.controller.signal, (x) => { run.partial = x; bump(run); });
      run.left = r.left;
      finish(r.answer, r.model || fallbackModel);
    } catch (e) {
      // الإيقاف يحفظ ما كُتب حتى الآن؛ ولا شيء مكتوب = لا جواب ولا خطأ.
      if (run.controller.signal.aborted) { if (run.partial.trim()) finish(`${run.partial.trim()} …`, fallbackModel); }
      else run.error = e;
    } finally { run.done = true; bump(run); }
  })();
  bump(run);
  return run;
}
