// واجهة المشغل الخاصة بالتطبيق: تعمل فوق <video> أو يوتيوب عبر PlayerApi، فيبدو الاثنان مشغلاً واحداً.
import { Captions, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { rates } from '../../lib/playerPrefs';
import { timeText } from '../../lib/watch';
import { usePrefs } from '../../ui/prefs';

export interface PlayerApi {
  playing: boolean; ended: boolean; time: number; duration: number; buffered: number; rate: number; volume: number; muted: boolean;
  play(): void; pause(): void; seek(to: number): void; setRate(r: number): void; setVolume(v: number): void; setMuted(m: boolean): void;
  /** غير موجودة في يوتيوب */
  pip?(): void; captions?: { on: boolean; toggle(): void };
}

const IDLE = 2800;

export default function PlayerShell({ api, children, onTheater, onPrev, onNext, className }: {
  api: PlayerApi; children: ReactNode; onTheater?(): void; onPrev?(): void; onNext?(): void; className?: string;
}) {
  const { t } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const timer = useRef(0);
  const touchAt = useRef<{ t: number; x: number }>({ t: 0, x: 0 });
  // الشريط يختفي بعد فترة من التشغيل دون حركة، ويعود مع أي حركة أو تركيز.
  const wake = () => { setShown(true); clearTimeout(timer.current); timer.current = window.setTimeout(() => setShown(false), IDLE); };
  useEffect(() => { if (!api.playing) { clearTimeout(timer.current); setShown(true); } else wake(); return () => clearTimeout(timer.current); }, [api.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => {}); };
  const toggle = () => (api.ended ? (api.seek(0), api.play()) : api.playing ? api.pause() : api.play());
  const skip = (s: number) => api.seek(Math.min(Math.max(api.time + s, 0), api.duration || 0));

  // اختصارات لوحة المفاتيح: تعمل ما لم يكن التركيز في حقل أو عنصر يتعامل معها بنفسه.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const target = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || target.closest('input:not([type=range]), textarea, select, dialog:not(.viewer), [contenteditable]')) return;
    const own = target.closest('button, a, summary, input[type=range]');
    const map: Record<string, () => void> = {
      KeyK: toggle, KeyJ: () => skip(-10), KeyL: () => skip(10), KeyM: () => api.setMuted(!api.muted), KeyF: toggleFull, KeyT: () => onTheater?.(),
      ...(e.shiftKey ? { KeyN: () => onNext?.(), KeyP: () => onPrev?.() } : {}),
      ...(own ? {} : { Space: toggle, ArrowLeft: () => skip(-5), ArrowRight: () => skip(5), ArrowUp: () => api.setVolume(Math.min(1, api.volume + 0.1)), ArrowDown: () => api.setVolume(Math.max(0, api.volume - 0.1)) }),
    };
    const run = map[e.code];
    if (run) { e.preventDefault(); wake(); run(); }
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);

  // نقرة على الشاشة: تشغيل أو إيقاف. نقرتان على جانب: قفز 10 ثوانٍ.
  const tap = (e: React.PointerEvent<HTMLDivElement>) => {
    wake();
    if (menu) { setMenu(false); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const now = Date.now();
    const prev = touchAt.current;
    touchAt.current = { t: now, x };
    if (now - prev.t < 320 && Math.abs(prev.x - x) < 0.2 && (x < 0.33 || x > 0.67)) { skip(x < 0.5 ? -10 : 10); touchAt.current = { t: 0, x: 0 }; return; }
    window.setTimeout(() => { if (touchAt.current.t === now) toggle(); }, 330);
  };

  const pct = api.duration ? Math.min(100, (api.time / api.duration) * 100) : 0;
  const bufferedPct = Math.min(100, api.buffered * 100);
  return (
    <div ref={box} className={`player pl ${className ?? ''}`} data-idle={api.playing && !shown && !menu ? '' : undefined} data-full={full ? '' : undefined}
      onPointerMove={wake} onFocus={wake}>
      <div className="pl-media">{children}</div>
      <div className="pl-tap" onPointerUp={tap} aria-hidden />
      {!api.playing && <button type="button" className="pl-big" aria-label={t(api.ended ? 'plReplay' : 'plPlay')} onClick={toggle}>{api.ended ? <RotateCcw size={34} aria-hidden /> : <Play size={34} className="flip" aria-hidden />}</button>}
      <div className="pl-bar" dir="ltr">
        <input type="range" className="pl-seek" min={0} max={Math.max(api.duration, 1)} step={0.1} value={Math.min(api.time, api.duration || 0)} aria-label={t('plSeek')}
          aria-valuetext={`${timeText(api.time)} / ${timeText(api.duration)}`} style={{ '--pl-p': `${pct}%`, '--pl-b': `${bufferedPct}%` } as React.CSSProperties}
          onChange={(e) => api.seek(Number(e.target.value))} />
        <div className="pl-row">
          <button type="button" className="pl-btn" aria-label={t(api.playing ? 'plPause' : 'plPlay')} onClick={toggle}>{api.playing ? <Pause size={22} aria-hidden /> : <Play size={22} aria-hidden />}</button>
          <button type="button" className="pl-btn pl-hide-s" aria-label={t('back10')} onClick={() => skip(-10)}><RotateCcw size={20} aria-hidden /></button>
          <button type="button" className="pl-btn pl-hide-s" aria-label={t('forward10')} onClick={() => skip(10)}><RotateCw size={20} aria-hidden /></button>
          <span className="pl-time" aria-hidden>{timeText(api.time)} / {timeText(api.duration)}</span>
          <span className="pl-gap" />
          <button type="button" className="pl-btn pl-hide-s" aria-label={t(api.muted ? 'unmute' : 'mute')} onClick={() => api.setMuted(!api.muted)}>{api.muted || api.volume === 0 ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}</button>
          <input type="range" className="pl-vol pl-hide-s" min={0} max={1} step={0.05} value={api.muted ? 0 : api.volume} aria-label={t('volume')} onChange={(e) => { api.setVolume(Number(e.target.value)); api.setMuted(false); }} />
          {api.captions && <button type="button" className="pl-btn" aria-pressed={api.captions.on} aria-label={t('captions')} onClick={api.captions.toggle}><Captions size={21} aria-hidden /></button>}
          <div className="pl-menu-wrap">
            <button type="button" className="pl-btn pl-rate" aria-haspopup="true" aria-expanded={menu} aria-label={t('speed')} onClick={() => setMenu(!menu)}><bdi>{`${api.rate}×`}</bdi></button>
            {menu && <ul className="pl-menu" role="menu">{rates.map((r) => (
              <li key={r} role="none"><button type="button" role="menuitemradio" aria-checked={r === api.rate} onClick={() => { api.setRate(r); setMenu(false); }}><bdi>{`${r}×`}</bdi></button></li>
            ))}</ul>}
          </div>
          {api.pip && document.pictureInPictureEnabled && <button type="button" className="pl-btn pl-hide-s" aria-label={t('pip')} onClick={api.pip}><PictureInPicture2 size={20} aria-hidden /></button>}
          <button type="button" className="pl-btn" aria-label={t('fullscreen')} onClick={toggleFull}>{full ? <Minimize size={20} aria-hidden /> : <Maximize size={20} aria-hidden />}</button>
        </div>
      </div>
    </div>
  );
}
