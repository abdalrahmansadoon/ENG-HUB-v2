// واجهة المشغل الخاصة بالتطبيق: تعمل فوق <video> أو مصدر آخر عبر PlayerApi، فيبدو الكل مشغلاً واحداً.
import { AlertTriangle, Captions, Check, Moon, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ExternalLink, FastForward, Gauge, Maximize, Minimize, Pause, PictureInPicture2, Play, Repeat, RotateCcw, Settings, SkipBack, SkipForward, SlidersHorizontal, Volume2, VolumeX } from '../../ui/brandIcons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { rateMin, rateMax, rates } from '../../lib/playerPrefs';
import { timeText } from '../../lib/watch';
import { usePrefs } from '../../ui/prefs';

export interface PlayerApi {
  playing: boolean; ended: boolean; time: number; duration: number; buffered: number; rate: number; volume: number; muted: boolean;
  play(): void; pause(): void; seek(to: number): void; setRate(r: number): void; setVolume(v: number): void; setMuted(m: boolean): void;
  /** غير موجودة في بعض المصادر */
  pip?(): void; captions?: { on: boolean; toggle(): void };
  /** يجري تحميل أو انتظار بيانات */
  loading?: boolean;
  /** الجودات المتاحة (بث متكيف). id -1 تعني تلقائي */
  quality?: { levels: { id: number; label: string }[]; current: number; set(id: number): void };
  loop?: { on: boolean; toggle(): void };
  /** تعذر التشغيل: إعادة المحاولة أو فتح المصدر الأصلي */
  error?: { retry(): void; href?: string };
  /** مدى السرعات التي يقبلها المصدر (الافتراضي 0.25 إلى 3) */
  rateRange?: [number, number];
}

type Page = 'main' | 'speed' | 'quality' | 'sleep';
const IDLE = 3000, HOLD_MS = 420, DOUBLE_MS = 320, CHAIN_MS = 800;
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const rateText = (r: number) => `${Math.round(r * 100) / 100}×`;

export default function PlayerShell({ api, children, onTheater, onPrev, onNext, className, title }: {
  api: PlayerApi; children: ReactNode; onTheater?(): void; onPrev?(): void; onNext?(): void; className?: string; title?: string;
}) {
  const { t, lang } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const seekBox = useRef<HTMLDivElement>(null);
  const gear = useRef<HTMLButtonElement>(null);
  const menuBox = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(true);
  const [menu, setMenu] = useState<Page | null>(null);
  const [full, setFull] = useState(false);
  const [flash, setFlash] = useState<{ side: 'back' | 'fwd'; n: number; k: number } | null>(null);
  const [boost, setBoost] = useState(false);
  const [swipe, setSwipe] = useState<number | null>(null);   // موضع السحب الأفقي على الشاشة
  const [scrub, setScrub] = useState<number | null>(null);   // موضع السحب على شريط التقدم
  const [hover, setHover] = useState<number | null>(null);   // 0..1 فوق الشريط
  const timer = useRef(0);
  const apiRef = useRef(api); apiRef.current = api;
  const shownRef = useRef(shown); shownRef.current = shown;
  const dragging = useRef(false);
  const gesture = useRef<{ x: number; y: number; hold: boolean; swipe: boolean; start: number; timer: number; rate: number; wasShown: boolean; to: number } | null>(null);
  const lastTap = useRef({ t: 0, zone: '' });
  const chain = useRef({ zone: '', n: 0, at: 0 });
  const single = useRef(0);
  const [lo, hi] = api.rateRange ?? [rateMin, rateMax];

  // الشريط يختفي بعد فترة من التشغيل دون حركة، ويعود مع أي حركة أو تركيز.
  const wake = () => { setShown(true); clearTimeout(timer.current); timer.current = window.setTimeout(() => setShown(false), IDLE); };
  useEffect(() => { if (!api.playing) { clearTimeout(timer.current); setShown(true); } else wake(); return () => clearTimeout(timer.current); }, [api.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { clearTimeout(single.current); clearTimeout(gesture.current?.timer); }, []);

  useEffect(() => {
    const change = () => {
      const on = document.fullscreenElement === box.current;
      setFull(on);
      // على الهاتف: الأفقي عند ملء الشاشة، ويرجع عند الخروج
      const o = screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> };
      if (matchMedia('(pointer: coarse)').matches) { if (on) void o.lock?.('landscape').catch(() => {}); else o.unlock?.(); }
    };
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  const toggleFull = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => {}); };
  const toggle = () => { const a = apiRef.current; if (a.ended) { a.seek(0); a.play(); } else if (a.playing) a.pause(); else a.play(); };
  const jump = (s: number) => { const a = apiRef.current; a.seek(clamp(a.time + s, 0, a.duration || 0)); };
  const skip = (s: number) => { jump(s); setFlash({ side: s < 0 ? 'back' : 'fwd', n: Math.abs(s), k: Date.now() }); };
  const setRate = (r: number) => apiRef.current.setRate(Math.round(clamp(r, lo, hi) * 100) / 100);
  useEffect(() => { if (!flash) return; const id = window.setTimeout(() => setFlash(null), 700); return () => clearTimeout(id); }, [flash]);

  // القائمة: الإغلاق بـ Esc، والتركيز يدخلها ثم يعود إلى الزر
  const closedAt = useRef(0);
  const [pos, setPos] = useState<React.CSSProperties>();
  const [sleep, setSleep] = useState(0);
  const closeMenu = () => { closedAt.current = Date.now(); setMenu(null); gear.current?.focus(); };
  // القائمة تظهر فوق زر الإعدادات مباشرة. النقر على الزر وهي مفتوحة يغلقها فقط.
  const openMenu = () => {
    if (menu) { closeMenu(); return; }
    if (Date.now() - closedAt.current < 350) return;
    const r = gear.current?.getBoundingClientRect();
    if (r) setPos({ '--mr': `${Math.max(innerWidth - r.right - 4, 8)}px`, '--mb': `${innerHeight - r.top + 8}px` } as React.CSSProperties);
    setMenu('main');
  };
  // مؤقت النوم: يوقف الفيديو بعد المدة المختارة
  useEffect(() => { if (!sleep) return; const id = window.setTimeout(() => { apiRef.current.pause(); setSleep(0); }, sleep * 60000); return () => clearTimeout(id); }, [sleep]);
  // إبقاء الشاشة مضاءة أثناء التشغيل
  useEffect(() => {
    if (!api.playing) return;
    let lock: WakeLockSentinel | undefined, gone = false;
    const get = () => { navigator.wakeLock?.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }).catch(() => {}); };
    const vis = () => { if (document.visibilityState === 'visible') get(); };
    get(); document.addEventListener('visibilitychange', vis);
    return () => { gone = true; document.removeEventListener('visibilitychange', vis); void lock?.release(); };
  }, [api.playing]);
  // أزرار الإشعار وشاشة القفل في الهاتف
  const nav = useRef({ onPrev, onNext }); nav.current = { onPrev, onNext };
  useEffect(() => {
    const ms = navigator.mediaSession; if (!ms) return;
    const set = (a: MediaSessionAction, f: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, f); } catch { /* غير مدعوم */ } };
    try { ms.metadata = new MediaMetadata({ title: title ?? '', artist: 'ENG HUB' }); } catch { /* غير مدعوم */ }
    set('play', () => apiRef.current.play()); set('pause', () => apiRef.current.pause());
    set('seekbackward', () => jump(-10)); set('seekforward', () => jump(10));
    set('seekto', (d) => { if (d.seekTime != null) apiRef.current.seek(d.seekTime); });
    set('previoustrack', onPrev ? () => nav.current.onPrev?.() : null); set('nexttrack', onNext ? () => nav.current.onNext?.() : null);
    return () => { (['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'] as MediaSessionAction[]).forEach((a) => set(a, null)); };
  }, [title, !!onPrev, !!onNext]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (navigator.mediaSession) navigator.mediaSession.playbackState = api.playing ? 'playing' : 'paused'; }, [api.playing]);
  useEffect(() => { if (menu) menuBox.current?.querySelector<HTMLElement>('button, input')?.focus(); }, [menu]);

  // اختصارات لوحة المفاتيح: تعمل ما لم يكن التركيز في حقل أو عنصر يتعامل معها بنفسه.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const target = e.target as HTMLElement;
    if (e.code === 'Escape' && menu) { e.preventDefault(); closeMenu(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || target.closest('input:not([type=range]), textarea, select, dialog:not(.viewer), [contenteditable]')) return;
    const own = target.closest('button, a, summary, input[type=range], [role=slider]');
    const dur = api.duration || 0;
    const digit = /^(Digit|Numpad)(\d)$/.exec(e.code);
    const map: Record<string, () => void> = {
      KeyK: toggle, KeyJ: () => skip(-10), KeyL: () => skip(10), KeyM: () => api.setMuted(!api.muted), KeyF: toggleFull, KeyT: () => onTheater?.(),
      KeyC: () => api.captions?.toggle(), Home: () => api.seek(0), End: () => api.seek(Math.max(dur - 0.5, 0)),
      ...(digit && !e.shiftKey ? { [e.code]: () => api.seek(dur * Number(digit[2]) / 10) } : {}),
      ...(e.shiftKey ? { KeyN: () => onNext?.(), KeyP: () => onPrev?.(), Period: () => setRate(api.rate + 0.25), Comma: () => setRate(api.rate - 0.25) } : {}),
      ...(own ? {} : { ArrowLeft: () => skip(-5), ArrowRight: () => skip(5), ArrowUp: () => api.setVolume(Math.min(1, api.volume + 0.1)), ArrowDown: () => api.setVolume(Math.max(0, api.volume - 0.1)) }),
    };
    // مسافة: ضغطة قصيرة تشغّل/توقف (عند رفع المفتاح)، ومطوّلة تسرّع 2× ما دامت مضغوطة
    if (e.code === 'Space' && !own) {
      e.preventDefault(); wake();
      if (!e.repeat) spaceKey.current = window.setTimeout(() => {
        const a = apiRef.current;
        if (a.playing) { spaceRate.current = a.rate; spaceHeld.current = true; a.setRate(clamp(2, lo, hi)); setBoost(true); }
      }, HOLD_MS);
      return;
    }
    const run = map[e.code];
    if (run) { e.preventDefault(); wake(); run(); }
  };
  const spaceKey = useRef(0), spaceRate = useRef(1), spaceHeld = useRef(false);
  const spaceUp = () => {
    clearTimeout(spaceKey.current);
    if (spaceHeld.current) { spaceHeld.current = false; apiRef.current.setRate(spaceRate.current); setBoost(false); return; }
    toggle();
  };
  const spaceUpRef = useRef(spaceUp);
  spaceUpRef.current = spaceUp;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => { if (box.current && (box.current.matches(':hover') || box.current.contains(document.activeElement) || menuBox.current?.contains(document.activeElement) || document.fullscreenElement === box.current)) keys.current(e); };
    const release = (e: KeyboardEvent) => { if (e.code === 'Space' && spaceKey.current) { const was = spaceKey.current; spaceKey.current = 0; clearTimeout(was); spaceUpRef.current(); } };
    addEventListener('keydown', listen); addEventListener('keyup', release);
    return () => { removeEventListener('keydown', listen); removeEventListener('keyup', release); };
  }, []);

  // ===== لمس الشاشة =====
  // ضغطة مطوّلة: سرعة 2× مؤقتة. سحب أفقي: تنقل. نقرتان على جانب: قفز 10 ثوانٍ وتتراكم. نقرتان في الوسط: ملء الشاشة.
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.currentTarget; el.setPointerCapture(e.pointerId);
    const wasShown = shownRef.current; wake();
    const tm = window.setTimeout(() => {
      const g = gesture.current, a = apiRef.current;
      if (!g || g.swipe || !a.playing) return;
      g.hold = true; g.rate = a.rate; a.setRate(clamp(2, lo, hi)); setBoost(true); navigator.vibrate?.(12);
    }, HOLD_MS);
    gesture.current = { x: e.clientX, y: e.clientY, hold: false, swipe: false, start: apiRef.current.time, timer: tm, rate: 1, wasShown, to: apiRef.current.time };
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    wake();
    const g = gesture.current; if (!g || g.hold) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, w = e.currentTarget.clientWidth || 1;
    if (!g.swipe && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4 && apiRef.current.duration) { g.swipe = true; clearTimeout(g.timer); }
    else if (!g.swipe && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) clearTimeout(g.timer);
    if (g.swipe) { const d = apiRef.current.duration; g.to = clamp(g.start + (dx / w) * Math.min(d, 240), 0, d); setSwipe(g.to); }
  };
  const end = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gesture.current; gesture.current = null; if (!g) return;
    clearTimeout(g.timer);
    if (g.hold) { apiRef.current.setRate(g.rate); setBoost(false); return; }
    if (g.swipe) { if (!cancelled) apiRef.current.seek(g.to); setSwipe(null); return; }
    if (cancelled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    tap((e.clientX - rect.left) / rect.width, e.pointerType !== 'mouse', g.wasShown);
  };
  const bump = (zone: 'back' | 'fwd') => {
    const c = chain.current; c.n += 10; c.at = Date.now();
    jump(zone === 'back' ? -10 : 10); setFlash({ side: zone, n: c.n, k: Date.now() });
  };
  const tap = (f: number, touch: boolean, wasShown: boolean) => {
    const now = Date.now(), zone = f < 0.33 ? 'back' : f > 0.67 ? 'fwd' : 'mid', c = chain.current;
    if (zone !== 'mid' && c.zone === zone && now - c.at < CHAIN_MS) { clearTimeout(single.current); bump(zone); return; }
    if (now - lastTap.current.t < DOUBLE_MS && lastTap.current.zone === zone) {
      clearTimeout(single.current); lastTap.current = { t: 0, zone: '' };
      if (zone === 'mid') toggleFull(); else { chain.current = { zone, n: 0, at: now }; bump(zone); }
      return;
    }
    lastTap.current = { t: now, zone };
    // على اللمس: النقرة تُظهر الأدوات أو تخفيها. بالفأرة: تشغّل أو توقف.
    single.current = window.setTimeout(() => {
      if (!touch) { toggle(); return; }
      if (wasShown && apiRef.current.playing) setShown(false); else wake();
    }, DOUBLE_MS);
  };

  // ===== شريط التقدم =====
  const frac = (e: { clientX: number }) => { const r = seekBox.current!.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
  const seekDown = (e: React.PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; setScrub(frac(e) * api.duration); wake(); };
  const seekMove = (e: React.PointerEvent<HTMLDivElement>) => { const f = frac(e); setHover(f); if (dragging.current) setScrub(f * api.duration); };
  const seekUp = (e: React.PointerEvent<HTMLDivElement>) => { if (!dragging.current) return; dragging.current = false; api.seek(frac(e) * api.duration); setScrub(null); };
  const seekKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = api.duration || 0;
    const to = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? api.time - 5 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? api.time + 5 : e.key === 'PageDown' ? api.time - d / 10 : e.key === 'PageUp' ? api.time + d / 10 : e.key === 'Home' ? 0 : e.key === 'End' ? d : null;
    if (to === null) return;
    e.preventDefault(); e.stopPropagation(); api.seek(clamp(to, 0, d)); wake();
  };

  const shownTime = scrub ?? api.time;
  const pct = api.duration ? clamp((shownTime / api.duration) * 100, 0, 100) : 0;
  const bufferedPct = clamp(api.buffered * 100, 0, 100);
  const bubbleAt = scrub !== null ? pct : hover !== null ? hover * 100 : null;
  const bubbleTime = scrub !== null ? scrub : hover !== null ? hover * api.duration : 0;
  const Fwd = lang === 'ar' ? ChevronLeft : ChevronRight, Back = lang === 'ar' ? ChevronRight : ChevronLeft;
  const showCenter = !api.error && !(api.loading && api.playing);
  const presets = rates.filter((r) => r >= lo && r <= hi);
  const idle = api.playing && !shown && !menu && scrub === null;
  const PlayIcon = api.ended ? RotateCcw : api.playing ? Pause : Play;

  return (
    <div ref={box} dir="ltr" className={`player pl ${className ?? ''}`} data-idle={idle ? '' : undefined} data-full={full ? '' : undefined} data-boost={boost ? '' : undefined} data-paused={api.playing ? undefined : ''}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') wake(); }} onFocus={wake}>
      <div className="pl-media">{children}</div>
      <div className="pl-tap" onPointerDown={down} onPointerMove={move} onPointerUp={(e) => end(e, false)} onPointerCancel={(e) => end(e, true)} aria-hidden />

      <div className="pl-top">
        {title && <div className="pl-title"><bdi dir="auto">{title}</bdi></div>}
        <div className="pl-top-actions">
          {api.captions && <button type="button" className="pl-btn" aria-pressed={api.captions.on} aria-label={t('captions')} onClick={api.captions.toggle}><Captions size={22} aria-hidden /></button>}
          {api.pip && document.pictureInPictureEnabled && <button type="button" className="pl-btn pl-wide" aria-label={t('pip')} onClick={api.pip}><PictureInPicture2 size={20} aria-hidden /></button>}
        </div>
      </div>

      {boost && <div className="pl-boost" role="status"><FastForward size={16} aria-hidden /><bdi>{rateText(clamp(2, lo, hi))}</bdi></div>}
      {swipe !== null && <div className="pl-swipe" aria-hidden><bdi>{timeText(swipe)}</bdi><small><bdi>{timeText(api.duration)}</bdi></small></div>}
      {api.loading && !api.error && <div className="pl-spin" role="status" aria-label={t('plLoading')} />}
      {flash && <div key={flash.k} className={`pl-flash is-${flash.side}`} aria-hidden>{flash.side === 'back' ? <ChevronsLeft size={28} /> : <ChevronsRight size={28} />}<bdi>{flash.n}</bdi><small>{t('plSecShort')}</small></div>}
      {api.error && <div className="pl-error" role="alert"><AlertTriangle size={30} aria-hidden /><p>{t('plFailed')}</p>
        <div className="actions"><button type="button" className="btn small signal" onClick={api.error.retry}><RotateCcw size={16} aria-hidden />{t('plRetry')}</button>
          {api.error.href && <a className="btn small" href={api.error.href} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden />{t('openLink')}</a>}</div></div>}

      {showCenter && <div className="pl-center">
        {onPrev && <button type="button" className="pl-btn pl-side" aria-label={t('plPrev')} onClick={onPrev}><SkipBack size={24} aria-hidden /></button>}
        <button type="button" className="pl-btn pl-side pl-narrow" aria-label={t('back10')} onClick={() => skip(-10)}><ChevronsLeft size={24} aria-hidden /><b>10</b></button>
        <button type="button" className="pl-main" aria-label={t(api.ended ? 'plReplay' : api.playing ? 'plPause' : 'plPlay')} onClick={toggle}><PlayIcon size={34} aria-hidden /></button>
        <button type="button" className="pl-btn pl-side pl-narrow" aria-label={t('forward10')} onClick={() => skip(10)}><ChevronsRight size={24} aria-hidden /><b>10</b></button>
        {onNext && <button type="button" className="pl-btn pl-side" aria-label={t('plNext')} onClick={onNext}><SkipForward size={24} aria-hidden /></button>}
      </div>}

      <div className="pl-bar">
        <div className="pl-seek-wrap">
          {bubbleAt !== null && api.duration > 0 && <span className="pl-hover" style={{ left: `clamp(1.6rem, ${bubbleAt}%, calc(100% - 1.6rem))` }} aria-hidden>{timeText(bubbleTime)}</span>}
          <div ref={seekBox} className="pl-seek" role="slider" tabIndex={0} aria-label={t('plSeek')} aria-valuemin={0} aria-valuemax={Math.round(api.duration)} aria-valuenow={Math.round(shownTime)}
            aria-valuetext={`${timeText(shownTime)} / ${timeText(api.duration)}`} data-drag={scrub !== null ? '' : undefined} style={{ '--pl-p': `${pct}%`, '--pl-b': `${bufferedPct}%` } as React.CSSProperties}
            onPointerDown={seekDown} onPointerMove={seekMove} onPointerUp={seekUp} onPointerCancel={() => { dragging.current = false; setScrub(null); }} onPointerLeave={() => setHover(null)} onKeyDown={seekKey}>
            <span className="pl-track"><i className="pl-buf" /><i className="pl-prog" /></span><span className="pl-thumb" />
          </div>
        </div>
        <div className="pl-row">
          <button type="button" className="pl-btn pl-wide" aria-label={t(api.ended ? 'plReplay' : api.playing ? 'plPause' : 'plPlay')} onClick={toggle}><PlayIcon size={22} aria-hidden /></button>
          {onPrev && <button type="button" className="pl-btn pl-wide" aria-label={t('plPrev')} onClick={onPrev}><SkipBack size={20} aria-hidden /></button>}
          {onNext && <button type="button" className="pl-btn pl-wide" aria-label={t('plNext')} onClick={onNext}><SkipForward size={20} aria-hidden /></button>}
          <span className="pl-volbox pl-wide">
            <button type="button" className="pl-btn" aria-label={t(api.muted ? 'unmute' : 'mute')} onClick={() => api.setMuted(!api.muted)}>{api.muted || api.volume === 0 ? <VolumeX size={20} aria-hidden /> : <Volume2 size={20} aria-hidden />}</button>
            <input type="range" className="pl-vol" min={0} max={1} step={0.05} value={api.muted ? 0 : api.volume} style={{ '--pl-p': `${(api.muted ? 0 : api.volume) * 100}%` } as React.CSSProperties} aria-label={t('volume')} onChange={(e) => { api.setVolume(Number(e.target.value)); api.setMuted(false); }} />
          </span>
          <span className="pl-time" aria-hidden><bdi>{timeText(shownTime)}</bdi><span> / </span><bdi>{timeText(api.duration)}</bdi></span>
          <span className="pl-gap" />
          <button ref={gear} type="button" className="pl-btn" aria-haspopup="dialog" aria-expanded={!!menu} aria-label={t('plSettings')} onClick={openMenu}><Settings size={21} aria-hidden />{api.rate !== 1 && <i className="pl-dot" aria-hidden />}</button>
          <button type="button" className="pl-btn" aria-label={t('fullscreen')} onClick={toggleFull}>{full ? <Minimize size={21} aria-hidden /> : <Maximize size={21} aria-hidden />}</button>
        </div>
      </div>
      <div className="pl-mini" aria-hidden><i style={{ width: `${pct}%` }} /></div>

      {menu && createPortal(<>
        <div className="pl-scrim" onPointerDown={() => { closedAt.current = Date.now(); setMenu(null); }} aria-hidden />
        <div ref={menuBox} className="pl-menu" dir={lang === 'ar' ? 'rtl' : 'ltr'} role="dialog" aria-label={t('plSettings')} style={pos}>
          {menu === 'main' && <div className="pl-list">
            <button type="button" className="pl-item" onClick={() => setMenu('speed')}><Gauge size={18} aria-hidden /><span>{t('speed')}</span><em><bdi>{api.rate === 1 ? t('plNormal') : rateText(api.rate)}</bdi></em><Fwd size={16} aria-hidden /></button>
            {api.quality && <button type="button" className="pl-item" onClick={() => setMenu('quality')}><SlidersHorizontal size={18} aria-hidden /><span>{t('plQuality')}</span><em><bdi>{api.quality.levels.find((l) => l.id === api.quality!.current)?.label}</bdi></em><Fwd size={16} aria-hidden /></button>}
            <button type="button" className="pl-item" onClick={() => setMenu('sleep')}><Moon size={18} aria-hidden /><span>{t('plSleep')}</span><em><bdi>{sleep ? `${sleep} ${t('plMin')}` : t('plOff')}</bdi></em><Fwd size={16} aria-hidden /></button>
            {api.loop && <button type="button" className="pl-item" role="switch" aria-checked={api.loop.on} onClick={api.loop.toggle}><Repeat size={18} aria-hidden /><span>{t('plLoop')}</span><i className="pl-switch" aria-hidden /></button>}
            {api.captions && <button type="button" className="pl-item" role="switch" aria-checked={api.captions.on} onClick={api.captions.toggle}><Captions size={18} aria-hidden /><span>{t('captions')}</span><i className="pl-switch" aria-hidden /></button>}
            {onTheater && <button type="button" className="pl-item pl-wide" onClick={() => { onTheater(); setMenu(null); }}><Maximize size={18} aria-hidden /><span>{t('theater')}</span></button>}
          </div>}
          {menu === 'speed' && <div className="pl-list">
            <button type="button" className="pl-item pl-head" onClick={() => setMenu('main')}><Back size={16} aria-hidden /><span>{t('speed')}</span><em dir="ltr"><bdi>{rateText(api.rate)}</bdi></em></button>
            <div className="pl-presets" dir="ltr" role="radiogroup" aria-label={t('speed')}>{presets.map((r) => <button key={r} type="button" role="radio" aria-checked={Math.abs(r - api.rate) < 0.001} onClick={() => setRate(r)}><bdi>{r === 1 ? '1×' : rateText(r)}</bdi></button>)}</div>
            <input type="range" className="pl-rate-range" dir="ltr" min={lo} max={hi} step={0.05} value={api.rate} aria-label={t('plCustomSpeed')} aria-valuetext={rateText(api.rate)}
              style={{ '--pl-p': `${((api.rate - lo) / (hi - lo)) * 100}%` } as React.CSSProperties} onChange={(e) => setRate(Number(e.target.value))} />
          </div>}
          {menu === 'quality' && api.quality && <div className="pl-list">
            <button type="button" className="pl-item pl-head" onClick={() => setMenu('main')}><Back size={16} aria-hidden /><span>{t('plQuality')}</span></button>
            {api.quality.levels.map((l) => <button key={l.id} type="button" className="pl-item" role="radio" aria-checked={l.id === api.quality!.current} onClick={() => { api.quality!.set(l.id); setMenu('main'); }}>
              <span className="pl-check">{l.id === api.quality!.current && <Check size={16} aria-hidden />}</span><span><bdi>{l.label}</bdi></span></button>)}
          </div>}
          {menu === 'sleep' && <div className="pl-list">
            <button type="button" className="pl-item pl-head" onClick={() => setMenu('main')}><Back size={16} aria-hidden /><span>{t('plSleep')}</span></button>
            {[0, 15, 30, 60, 90].map((m) => <button key={m} type="button" className="pl-item" role="radio" aria-checked={sleep === m} onClick={() => { setSleep(m); setMenu('main'); }}>
              <span className="pl-check">{sleep === m && <Check size={16} aria-hidden />}</span><span><bdi>{m ? `${m} ${t('plMin')}` : t('plOff')}</bdi></span></button>)}
          </div>}
        </div>
      </>, (box.current?.closest('dialog') ?? (document.fullscreenElement as HTMLElement | null) ?? document.body) as HTMLElement)}
    </div>
  );
}
