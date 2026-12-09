/** إملاء صوتي بتعرّف الكلام المدمج في المتصفح (Chrome وSafari)؛ لا خادم ولا رصيد. غير متاح في بعض المتصفحات فيُخفى الزر. */
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type Ctor = new () => Recognition;
const ctor = (): Ctor | null => {
  const w = globalThis as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
export const dictationSupported = () => ctor() !== null;

export interface Dictation { stop(): void }
/** يبدأ الإملاء. onText يستلم كل المنطوق النهائي حتى الآن والمؤقت (يُعرض ثم يُستبدل). onEnd مرة واحدة مع سبب الخطأ إن وُجد. */
export function startDictation(lang: 'ar' | 'en', onText: (final: string, interim: string) => void, onEnd: (error?: string) => void): Dictation | null {
  const Recognizer = ctor();
  if (!Recognizer) return null;
  const r = new Recognizer();
  r.lang = lang === 'en' ? 'en-US' : 'ar-EG';
  r.continuous = true; r.interimResults = true;
  let error: string | undefined;
  // يُعاد بناء النص كاملاً من كل النتائج في كل مرة: أندرويد يكرر النتائج النهائية فلا يصح الجمع التدريجي
  r.onresult = (e) => {
    let final = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const piece = e.results[i][0]?.transcript ?? '';
      if (e.results[i].isFinal) final += piece; else interim += piece;
    }
    onText(final, interim);
  };
  r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') error = e.error; };
  r.onend = () => onEnd(error);
  try { r.start(); } catch { return null; }
  return { stop: () => { try { r.stop(); } catch { /* انتهى */ } } };
}
