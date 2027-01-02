import { Pause, Play } from '../../ui/brandIcons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock } from '../../lib/voice';
import { usePrefs } from '../../ui/prefs';

const BARS = 36;
const RATES = [1, 1.5, 2];
// صوت واحد يعمل في كل مرة: بدء رسالة جديدة يوقف السابقة.
let playing: HTMLAudioElement | null = null;

/** شكل الموجة: ارتفاعات ثابتة مشتقة من معرّف الرسالة، تُظهر شكلاً مستقراً دون تحليل الصوت. */
const wave = (seed: string) => {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out: number[] = [];
  let prev = 0.5;
  for (let i = 0; i < BARS; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const r = ((h >>> 0) % 1000) / 1000;
    prev = Math.min(1, Math.max(0.18, prev * 0.45 + r * 0.7));
    out.push(prev);
  }
  return out;
};

export default function VoiceMessage({ id, url, seconds }: { id: string; url: string; seconds: number }) {
  const { t } = usePrefs();
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(seconds);
  const [rate, setRate] = useState(1);
  const [failed, setFailed] = useState(false);
  const bars = useMemo(() => wave(id), [id]);
  const done = length ? Math.min(time / length, 1) : 0;

  useEffect(() => () => { if (playing === audio.current) playing = null; }, []);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (el.paused) {
      if (playing && playing !== el) playing.pause();
      playing = el;
      el.playbackRate = rate;
      void el.play().catch(() => setFailed(true));
    } else el.pause();
  };
  const seek = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = audio.current;
    if (!el || !length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const f = Math.min(1, Math.max(0, (rtl ? r.right - e.clientX : e.clientX - r.left) / r.width));
    el.currentTime = f * length;
    setTime(el.currentTime);
  };
  const cycle = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  return (
    <div className={on ? 'g3-c-vm is-on' : 'g3-c-vm'} role="group" aria-label={t('cVoiceMessage')}>
      <audio ref={audio} src={url} preload="none"
        onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setTime(0); }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLength(d); }}
        onError={() => setFailed(true)} />
      <button type="button" className="g3-c-vm-btn" aria-label={t(on ? 'plPause' : 'plPlay')} onClick={toggle}>
        {on ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden className="g3-c-vm-play" />}
      </button>
      <div className="g3-c-vm-main">
        <div className="g3-c-vm-wave" role="slider" tabIndex={0} aria-label={t('cVoiceSeek')} aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(time)}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e); }}
          onPointerMove={(e) => { if (e.buttons) seek(e); }}
          onKeyDown={(e) => { const el = audio.current; if (!el) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const dir = (e.key === 'ArrowRight' ? 1 : -1) * (getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1); el.currentTime = Math.min(length, Math.max(0, el.currentTime + 5 * dir)); setTime(el.currentTime); } }}>
          {bars.map((h, i) => <i key={i} className={i / BARS < done ? 'is-played' : ''} style={{ height: `${Math.round(h * 100)}%` }} />)}
        </div>
        <div className="g3-c-vm-meta">
          <bdi className="g3-c-vm-time">{failed ? t('videoError') : clock(on || time > 0 ? time : length)}</bdi>
          <button type="button" className="g3-c-vm-rate" aria-label={t('speed')} onClick={cycle}><bdi>{`${rate}×`}</bdi></button>
        </div>
      </div>
    </div>
  );
}
