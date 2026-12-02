/** الرسالة الصوتية ملف عادي في الرسالة (fileUrl)، واسمه يحمل مدتها: voice-<ثوانٍ>.webm. فلا حاجة لقواعد جديدة. */
export const MAX_VOICE = 300;
const NAME = /^voice-(\d{1,3})\.(webm|mp4)$/;

export const voiceSeconds = (fileName?: string): number | null => {
  const m = NAME.exec(fileName ?? '');
  return m ? Math.min(Number(m[1]), MAX_VOICE) : null;
};
export const voiceName = (seconds: number, mime: string) => `voice-${Math.max(1, Math.min(Math.round(seconds), MAX_VOICE))}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** صيغة يسجلها هذا المتصفح: webm على كروم وفايرفوكس، وmp4 على سفاري. */
export function pickMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}
