import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_VOICE, pickMime, voiceName } from '../../lib/voice';

/** تسجيل صوتي: start يطلب الميكروفون، stop يعيد الملف، cancel يرميه. الميكروفون يُغلق دائماً عند الانتهاء. */
export function useRecorder() {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [denied, setDenied] = useState(false);
  const live = useRef<{ rec: MediaRecorder; stream: MediaStream; chunks: Blob[]; started: number; timer: number } | null>(null);
  const mime = pickMime();

  const release = useCallback(() => {
    const l = live.current;
    if (!l) return;
    clearInterval(l.timer);
    l.stream.getTracks().forEach((x) => x.stop());
    live.current = null;
    setSeconds(null);
  }, []);
  useEffect(() => release, [release]);

  const start = useCallback(async (onLimit: () => void) => {
    if (!mime || live.current) return false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      rec.start(1000);
      const started = Date.now();
      const timer = window.setInterval(() => {
        const s = Math.floor((Date.now() - started) / 1000);
        setSeconds(s);
        if (s >= MAX_VOICE) onLimit();
      }, 250);
      live.current = { rec, stream, chunks, started, timer };
      setSeconds(0); setDenied(false);
      return true;
    } catch { setDenied(true); return false; }
  }, [mime]);

  /** ينهي التسجيل ويعيد ملفاً، أو null إن كان أقصر من ثانية. */
  const stop = useCallback(() => new Promise<File | null>((resolve) => {
    const l = live.current;
    if (!l) return resolve(null);
    const secs = (Date.now() - l.started) / 1000;
    l.rec.onstop = () => {
      const blob = new Blob(l.chunks, { type: mime ?? 'audio/webm' });
      release();
      resolve(secs < 1 || !blob.size ? null : new File([blob], voiceName(secs, mime ?? ''), { type: blob.type }));
    };
    l.rec.state !== 'inactive' ? l.rec.stop() : l.rec.onstop?.(new Event('stop'));
  }), [mime, release]);

  return { supported: !!mime, seconds, denied, start, stop, cancel: release };
}
