// مشغل الفيديو: واجهته (PlayerShell) من تصميم التطبيق فوق ملف الفيديو أو يوتيوب.
// يستدعي PlayerEvents ليستمر حفظ الموضع ونسبة المشاهدة. درايف وفيميو لا يسمحان بالتحكم فيبقى مشغلهما.
import { Maximize2, Minimize2 } from '../../ui/brandIcons';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadPlayer, savePlayer } from '../../lib/playerPrefs';
import { driveId, isVimeo, type Media } from '../../lib/video';
import { timeText } from '../../lib/watch';
import { isYouTube, loadYouTube, type YTPlayer } from '../../lib/youtube';
import { usePrefs } from '../../ui/prefs';
import PlayerShell, { type PlayerApi } from './PlayerShell';

export interface PlayerEvents {
  /** قراءة دورية أثناء التشغيل */
  onSample(position: number, duration: number, rate: number): void;
  /** قفز في الفيديو: لا يُحتسب ما بين الموضعين */
  onBreak(): void;
  onPlay(): void;
  onStop(position: number, duration: number): void;
  onEnded(): void;
}
interface Props {
  media: Exclude<Media, { type: 'link' }>; title: string; captions?: string;
  /** ثانية الاستئناف، أو null ما دامت غير معروفة بعد */
  resume: number | null;
  autoPlay?: boolean;
  events: PlayerEvents;
  onPrev?(): void; onNext?(): void;
  /** يملؤه المشغل ليقرأ الصفحة الموضع الحالي وتقفز إلى ثانية معينة (ملاحظات وفصول) */
  control?: { current: PlayerControl | null };
}
export interface PlayerControl { time(): number; seek(to: number): void }
const blank = { loading: true, playing: false, ended: false, time: 0, duration: 0, buffered: 0, rate: 1, volume: 1, muted: false };

export default function VideoPlayer(props: Props) {
  const { media } = props;
  const { t } = usePrefs();
  const [theater, setTheater] = useState(false);
  useEffect(() => {
    if (!theater) return;
    document.documentElement.dataset.theater = '';
    // يتغير ارتفاع المشغل، فنعيده كاملاً إلى مرمى النظر.
    requestAnimationFrame(() => document.querySelector('.player')?.scrollIntoView({ block: 'center' }));
    return () => { delete document.documentElement.dataset.theater; };
  }, [theater]);
  const onTheater = () => setTheater((v) => !v);
  const toggle = (
    <button type="button" className="btn small wide-only" aria-pressed={theater} onClick={onTheater}>
      {theater ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}{t('theater')}
    </button>
  );
  if (media.type === 'file' || media.type === 'hls') return <FilePlayer {...props} media={media} hls={media.type === 'hls'} toggle={toggle} onTheater={onTheater} />;
  if (isYouTube(media.src)) return <><YouTubePlayer {...props} onTheater={onTheater} />{<div className="player-tools">{toggle}</div>}</>;
  if (isVimeo(media.src)) return <><VimeoPlayer {...props} onTheater={onTheater} />{<div className="player-tools">{toggle}</div>}</>;
  const drive = driveId(media.src);
  if (drive) return <DrivePlayer {...props} id={drive} toggle={toggle} onTheater={onTheater} />;
  return (
    <>
      <div className="player"><iframe src={media.src} title={props.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>
      <div className="player-tools">{toggle}</div>
    </>
  );
}

function YouTubePlayer({ media, title, resume, autoPlay, events, control }: Props & { onTheater(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(events);
  live.current = events;
  const yt = useRef<YTPlayer | null>(null);
  if (control) control.current = { time: () => yt.current?.getCurrentTime?.() ?? 0, seek: (to) => { yt.current?.seekTo?.(to, true); yt.current?.playVideo?.(); } };
  const ready = resume !== null;
  // اختصارات لوحة المفاتيح قبل أن يأخذ الإطار التركيز (بعد النقر داخله يتولاها يوتيوب بنفسه):
  // مسافة = تشغيل/إيقاف، مسافة مطوّلة = 2× ما دامت مضغوطة، أسهم = ±5 ثوانٍ، J/L = ±10، K = تشغيل/إيقاف.
  useEffect(() => {
    let timer = 0, boosted = false, before = 1;
    const active = (e: KeyboardEvent) => {
      const el = box.current, p = yt.current;
      if (!el || !p || e.ctrlKey || e.metaKey || e.altKey) return null;
      if (!(el.matches(':hover') || document.fullscreenElement === el)) return null;
      if ((e.target as Element | null)?.closest?.('input, textarea, select, button, a, [contenteditable], dialog:not(.viewer)')) return null;
      return p;
    };
    const jump = (p: YTPlayer, by: number) => p.seekTo(Math.max(0, p.getCurrentTime() + by), true);
    const toggle = (p: YTPlayer) => (p.getPlayerState() === 1 ? p.pauseVideo() : p.playVideo());
    const down = (e: KeyboardEvent) => {
      const p = active(e); if (!p) return;
      const by: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, KeyJ: -10, KeyL: 10 };
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        timer = window.setTimeout(() => { if (p.getPlayerState() !== 1) return; boosted = true; before = p.getPlaybackRate(); p.setPlaybackRate(2); }, 420);
      } else if (e.code === 'KeyK') { e.preventDefault(); toggle(p); }
      else if (e.code in by) { e.preventDefault(); jump(p, by[e.code]); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      clearTimeout(timer);
      const p = yt.current;
      if (boosted) { boosted = false; p?.setPlaybackRate(before); return; }
      if (p && active(e)) toggle(p);
    };
    addEventListener('keydown', down); addEventListener('keyup', up);
    return () => { clearTimeout(timer); removeEventListener('keydown', down); removeEventListener('keyup', up); };
  }, []);
  // موضع البداية يثبت عند إنشاء الإطار: تحديثه لاحقاً يعيد تحميل الفيديو.
  const start = useRef(0);
  if (ready && !box.current?.firstChild) start.current = resume;
  useEffect(() => {
    const host = box.current;
    if (!ready || !host) return;
    const frame = document.createElement('iframe');
    // يوتيوب يعرض بمشغله الأصلي كاملاً. الواجهة البرمجية تبقى للمتابعة فقط (حفظ الموضع ونسبة المشاهدة).
    const query = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', origin: location.origin, controls: '1', fs: '1', iv_load_policy: '3', modestbranding: '1' });
    if (start.current) query.set('start', String(start.current));
    if (autoPlay) query.set('autoplay', '1');
    frame.src = `${media.src}?${query}`;
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    host.appendChild(frame);
    let player: YTPlayer | null = null;
    let timer = 0;
    let gone = false;
    const sample = () => { if (player?.getDuration) live.current.onSample(player.getCurrentTime(), player.getDuration(), player.getPlaybackRate()); };
    loadYouTube().then((api) => {
      if (gone) return;
      player = new api.Player(frame, { events: {
        onReady: () => { yt.current = player; const saved = loadPlayer(); player!.setVolume(saved.volume * 100); if (saved.muted) player!.mute(); player!.setPlaybackRate(saved.rate); },
        onStateChange: ({ data }) => {
          clearInterval(timer);
          if (data === 1) { live.current.onPlay(); sample(); timer = window.setInterval(sample, 1000); return; }
          if (!player?.getDuration) return;
          // 2 إيقاف، 0 نهاية، 3 تحميل بعد قفزة
          if (data === 2 || data === 0) { sample(); live.current.onStop(player.getCurrentTime(), player.getDuration()); }
          if (data === 3) live.current.onBreak();
          if (data === 0) live.current.onEnded();
        },
      } });
    }).catch((e) => console.warn('youtube-api', e)); // المشغل الأصلي يعمل دون المكتبة، يفقد الحفظ فقط
    return () => {
      gone = true; clearInterval(timer); yt.current = null;
      try { player?.destroy(); } catch { /* أُزيل الإطار بالفعل */ }
      host.replaceChildren();
    };
  }, [ready, media.src, title, autoPlay]);
  return <div className="player"><div className="yt-host" ref={box} /></div>;
}

function FilePlayer({ media, title, captions, resume, autoPlay, events, control, onPrev, onNext, toggle, onTheater, hls, onGiveUp }: Props & { toggle: ReactNode; onTheater(): void; hls?: boolean; onGiveUp?(): void }) {
  const { t, lang } = usePrefs();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(true);
  const [looping, setLooping] = useState(false);
  const [levels, setLevels] = useState<{ id: number; label: string }[]>([]);
  const [level, setLevel] = useState(-1);
  const engine = useRef<{ currentLevel: number } | null>(null);
  const [resumed, setResumed] = useState(0);
  const [state, setState] = useState(blank);
  const [cc, setCc] = useState(!!captions);
  const done = useRef(false);
  const read = useCallback(() => {
    const el = video.current;
    if (!el) return;
    const end = el.buffered.length ? el.buffered.end(el.buffered.length - 1) : 0;
    setState((p) => ({ ...p, playing: !el.paused && !el.ended, ended: el.ended, time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0,
      buffered: el.duration ? end / el.duration : 0, rate: el.playbackRate, volume: el.volume, muted: el.muted }));
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const saved = loadPlayer();
    el.volume = saved.volume; el.muted = saved.muted;
    el.defaultPlaybackRate = saved.rate; el.playbackRate = saved.rate;
    read();
  }, [read]);
  // الاستئناف مرة واحدة، وفقط إن لم يبدأ العضو التشغيل بنفسه.
  useEffect(() => {
    const el = video.current;
    if (!el || !loaded || resume === null || done.current) return;
    done.current = true;
    if (resume > 0 && el.currentTime < 3 && resume < el.duration - 10) { el.currentTime = resume; setResumed(resume); }
  }, [loaded, resume]);
  useEffect(() => {
    const track = video.current?.textTracks[0];
    if (track) track.mode = cc ? 'showing' : 'hidden';
  }, [cc, loaded]);

  // بث متكيف (HLS): سفاري يشغله مباشرة، وغيره عبر المكتبة التي تُحمَّل عند الحاجة فقط.
  useEffect(() => {
    const el = video.current;
    if (!hls || !el) return;
    if (el.canPlayType('application/vnd.apple.mpegurl')) { el.src = media.src; return; }
    let gone = false;
    let inst: InstanceType<typeof import('hls.js').default> | null = null;
    void import('hls.js').then(({ default: Hls }) => {
      if (gone) return;
      if (!Hls.isSupported()) { setFailed(true); return; }
      const h = inst = new Hls({ capLevelToPlayerSize: true, startPosition: resume && resume > 0 ? resume : -1 });
      engine.current = h;
      let retries = 0;
      h.on(Hls.Events.MANIFEST_PARSED, () => setLevels([{ id: -1, label: t('plAuto') }, ...h.levels.map((l, i) => ({ id: i, label: `${l.height}p` })).reverse()]));
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR && retries++ < 3) h.startLoad();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR && retries++ < 3) h.recoverMediaError();
        else setFailed(true);
      });
      h.loadSource(media.src); h.attachMedia(el);
    }).catch(() => setFailed(true));
    return () => { gone = true; engine.current = null; inst?.destroy(); };
  }, [hls, media.src, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  // مصدر لا يجيب (مثل ملف درايف الخاص): نتخلى عنه ليظهر البديل بدل شاشة سوداء.
  useEffect(() => {
    if (!onGiveUp || loaded) return;
    const id = window.setTimeout(onGiveUp, 5000);
    return () => clearTimeout(id);
  }, [onGiveUp, loaded]);
  useEffect(() => { if (video.current) video.current.loop = looping; }, [looping]);

  if (control) control.current = { time: () => video.current?.currentTime ?? 0, seek: (to) => { const el = video.current; if (el) { el.currentTime = to; void el.play().catch(() => undefined); } } };
  const api: PlayerApi = {
    ...state,
    play: () => void video.current?.play(), pause: () => video.current?.pause(),
    seek: (to) => { if (video.current) video.current.currentTime = to; },
    setRate: (r) => { if (video.current) video.current.playbackRate = r; },
    setVolume: (v) => { if (video.current) video.current.volume = v; },
    setMuted: (m) => { if (video.current) video.current.muted = m; },
    pip: () => { const el = video.current; if (el) (document.pictureInPictureElement ? document.exitPictureInPicture() : el.requestPictureInPicture()).catch((e) => console.error(e)); },
    captions: captions ? { on: cc, toggle: () => setCc((v) => !v) } : undefined,
    loading: busy,
    loop: { on: looping, toggle: () => setLooping((v) => !v) },
    quality: levels.length > 1 ? { levels, current: level, set: (id) => { if (engine.current) engine.current.currentLevel = id; setLevel(id); } } : undefined,
    error: failed ? { retry: () => { setFailed(false); setBusy(true); setAttempt((a) => a + 1); video.current?.load(); }, href: media.src } : undefined,
  };

  return (
    <>
      <PlayerShell api={api} onTheater={onTheater} onPrev={onPrev} onNext={onNext} title={title}>
        <video key={attempt} ref={video} src={hls ? undefined : media.src} playsInline preload="metadata" autoPlay={autoPlay} aria-label={title}
          // ملف الترجمة من مصدر آخر يحتاج طلباً بإذن CORS.
          crossOrigin={captions ? 'anonymous' : undefined}
          onError={() => { if (hls) return; if (onGiveUp) onGiveUp(); else setFailed(true); }}
          onLoadedMetadata={() => { setLoaded(true); setBusy(false); read(); }}
          onCanPlay={() => setBusy(false)} onWaiting={() => setBusy(true)} onPlaying={() => setBusy(false)}
          onDurationChange={read} onProgress={read} onSeeked={read}
          onTimeUpdate={(e) => { read(); const v = e.currentTarget; if (!v.paused && !v.seeking) events.onSample(v.currentTime, v.duration, v.playbackRate); }}
          onSeeking={events.onBreak}
          onPlay={() => { read(); events.onPlay(); }}
          onPause={(e) => { read(); events.onStop(e.currentTarget.currentTime, e.currentTarget.duration); }}
          onEnded={() => { read(); events.onEnded(); }}
          onVolumeChange={(e) => { read(); savePlayer({ volume: e.currentTarget.volume, muted: e.currentTarget.muted }); }}
          onRateChange={(e) => { read(); savePlayer({ rate: e.currentTarget.playbackRate }); }}>
          {captions && <track kind="captions" src={captions} srcLang={lang} label={t('captions')} default />}
        </video>
      </PlayerShell>
      {resumed > 0 && (
        <p className="resumed" role="status"><span>{t('resumedAt')} <bdi>{timeText(resumed)}</bdi></span>
          <button type="button" className="text-btn" onClick={() => { if (video.current) video.current.currentTime = 0; setResumed(0); }}>{t('fromStart')}</button></p>
      )}
      <div className="player-tools">{toggle}</div>
      <details className="shortcuts-help wide-only">
        <summary>{t('shortcuts_keys')}</summary>
        <dl>{([['K', 'playPause'], ['J / L', 'jump10'], ['← / →', 'jump5'], ['↑ / ↓', 'volume'], ['M', 'mute'], ['F', 'fullscreen'], ['T', 'theater'], ['Shift N / P', 'partMove']] as const)
          .map(([k, label]) => <div key={k}><dt><kbd dir="ltr">{k}</kbd></dt><dd>{t(label)}</dd></div>)}</dl>
      </details>
    </>
  );
}

/** درايف: نجرب رابطين مباشرين بمشغلنا. إن لم يعملا (ملف غير مشارَك أو لم تكتمل معالجته) نعرض شرحاً واضحاً بدل شاشة درايف السوداء. */
const driveLinks = (id: string) => [`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, `https://drive.google.com/uc?export=download&id=${id}`];
function DrivePlayer({ id, toggle, ...props }: Props & { id: string; toggle: ReactNode; onTheater(): void }) {
  const links = driveLinks(id);
  const [step, setStep] = useState(0);
  // الملف الخاص لا يقبل مشغلنا: نعرض مشغل درايف نفسه مع شرح كيف يصير الملف قابلاً للتشغيل عندنا.
  if (step >= links.length) return <DrivePreview id={id} src={props.media.src} title={props.title} toggle={toggle} />;
  return <FilePlayer key={step} {...props} media={{ type: 'file', src: links[step] }} toggle={toggle} onGiveUp={() => setStep((n) => n + 1)} />;
}

/** معاينة درايف نفسها: واجهتها لا تُعدَّل، لذا نعطيها إطاراً أوسع على الهاتف وخلفية فاتحة وزر تكبير خاصاً بنا. */
function DrivePreview({ id, src, title, toggle }: { id: string; src: string; title: string; toggle: ReactNode }) {
  const { t } = usePrefs();
  const box = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const enlarge = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => {}); };
  return (
    <>
      <div className="player is-drive" ref={box}><iframe src={src} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>
      <div className="player-tools">{toggle}
        <button type="button" className="btn small" aria-pressed={full} onClick={enlarge}><Maximize2 size={16} aria-hidden />{t('fullscreen')}</button>
        <a className="btn small" href={`https://drive.google.com/file/d/${id}/view`} target="_blank" rel="noopener noreferrer">{t('openInDrive')}</a>
      </div>
      <p className="player-note">{t('driveHint')}</p>
    </>
  );
}

/** فيميو: يُتحكم به برسائل المتصفح الرسمية. إن لم يستجب خلال 8 ثوانٍ يعود مشغله الأصلي. */
function VimeoPlayer({ media, title, resume, autoPlay, events, control, onPrev, onNext, onTheater }: Props & { onTheater(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(events);
  live.current = events;
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [state, setState] = useState(blank);
  const [native, setNative] = useState(false);
  const [looping, setLooping] = useState(false);
  const loop = useRef(false);
  const ready = resume !== null && !native;
  const start = useRef(0);
  if (ready && !box.current?.firstChild) start.current = resume;
  const send = (method: string, value?: unknown) => frame.current?.contentWindow?.postMessage(JSON.stringify({ method, value }), 'https://player.vimeo.com');
  useEffect(() => {
    const host = box.current;
    if (!ready || !host) return;
    const el = document.createElement('iframe');
    const id = `vm${Math.random().toString(36).slice(2, 8)}`;
    const query = new URLSearchParams({ api: '1', player_id: id, controls: '0', playsinline: '1', dnt: '1', title: '0', byline: '0', portrait: '0', badge: '0', autopause: '0' });
    if (autoPlay) query.set('autoplay', '1');
    el.src = `${media.src}?${query}${start.current ? `#t=${start.current}s` : ''}`;
    el.title = title; el.allow = 'autoplay; fullscreen; picture-in-picture'; el.referrerPolicy = 'strict-origin-when-cross-origin';
    host.appendChild(el); frame.current = el;
    let alive = false;
    let sampled = 0;
    const giveUp = window.setTimeout(() => { if (!alive) setNative(true); }, 8000);
    const listen = (e: MessageEvent) => {
      if (e.origin !== 'https://player.vimeo.com' || e.source !== el.contentWindow) return;
      let msg: { event?: string; data?: { seconds?: number; duration?: number; percent?: number } };
      try { msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      switch (msg.event) {
        case 'ready': {
          alive = true; clearTimeout(giveUp);
          for (const name of ['play', 'pause', 'finish', 'playProgress', 'loadProgress', 'seeked', 'bufferstart', 'bufferend', 'error']) send('addEventListener', name);
          const saved = loadPlayer(); send('setVolume', saved.muted ? 0 : saved.volume); send('setPlaybackRate', saved.rate);
          setState((s) => ({ ...s, loading: false, rate: saved.rate, volume: saved.volume, muted: saved.muted }));
          break;
        }
        case 'play': setState((s) => ({ ...s, playing: true, ended: false })); live.current.onPlay(); break;
        case 'pause': setState((s) => { live.current.onStop(s.time, s.duration); return { ...s, playing: false }; }); break;
        case 'finish':
          setState((s) => ({ ...s, playing: false, ended: true })); live.current.onEnded();
          if (loop.current) { send('setCurrentTime', 0); send('play'); }
          break;
        case 'playProgress': {
          const d = msg.data ?? {};
          setState((s) => ({ ...s, time: d.seconds ?? s.time, duration: d.duration ?? s.duration, loading: false }));
          if (Date.now() - sampled > 1000) { sampled = Date.now(); live.current.onSample(d.seconds ?? 0, d.duration ?? 0, 1); }
          break;
        }
        case 'loadProgress': setState((s) => ({ ...s, buffered: msg.data?.percent ?? s.buffered })); break;
        case 'seeked': break;
        case 'bufferstart': setState((s) => ({ ...s, loading: true })); break;
        case 'bufferend': setState((s) => ({ ...s, loading: false })); break;
        case 'error': setNative(true); break;
      }
    };
    addEventListener('message', listen);
    return () => { removeEventListener('message', listen); clearTimeout(giveUp); frame.current = null; host.replaceChildren(); };
  }, [ready, media.src, title, autoPlay]);
  if (control) control.current = { time: () => state.time, seek: (to) => { live.current.onBreak(); send('setCurrentTime', to); send('play'); setState((x) => ({ ...x, time: to })); } };
  const api: PlayerApi = {
    ...state,
    play: () => send('play'), pause: () => send('pause'),
    seek: (to) => { live.current.onBreak(); send('setCurrentTime', to); setState((s) => ({ ...s, time: to })); },
    setRate: (r) => { send('setPlaybackRate', r); setState((s) => ({ ...s, rate: r })); savePlayer({ rate: r }); },
    setVolume: (v) => { send('setVolume', v); setState((s) => ({ ...s, volume: v })); savePlayer({ volume: v }); },
    setMuted: (m) => { send('setVolume', m ? 0 : state.volume || 1); setState((s) => ({ ...s, muted: m })); savePlayer({ muted: m }); },
    loop: { on: looping, toggle: () => { loop.current = !loop.current; setLooping(loop.current); } },
    rateRange: [0.5, 2],
  };
  if (native) return <div className="player"><iframe src={media.src} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>;
  return <PlayerShell api={api} onTheater={onTheater} onPrev={onPrev} onNext={onNext} className="pl-yt" title={title}><div className="pl-yt-host" ref={box} /></PlayerShell>;
}
