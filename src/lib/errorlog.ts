/** سقف ما يرسله الجهاز في الجلسة الواحدة، حتى لا تستهلك حلقة أخطاء حصة الكتابة. */
export const MAX_REPORTS = 5;

/** يقصّ النص إلى حدود القواعد */
export const clip = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** أخطاء لا فائدة منها: إلغاء مقصود، أو مشاكل إضافات المتصفح والشبكة. */
const noise = [/ResizeObserver loop/i, /^Script error\.?$/i, /AbortError/i, /Failed to fetch|NetworkError|Load failed/i, /chrome-extension:|moz-extension:/i];

/** هل يُبلَّغ عن هذا الخطأ؟ بلا تكرار لنفس الرسالة وضمن السقف. */
export function shouldReport(message: string, seen: Set<string>, max = MAX_REPORTS): boolean {
  const text = clip(message, 300);
  if (!text || seen.size >= max || seen.has(text) || noise.some((n) => n.test(message))) return false;
  seen.add(text);
  return true;
}
