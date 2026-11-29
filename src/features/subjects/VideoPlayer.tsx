// مشغل الفيديو معزول في هذا الملف ليسهل استبداله بمشغلك الخاص:
// يكفي أن يستدعي المشغل الجديد دوال PlayerEvents حتى يستمر حفظ الموضع ونسبة المشاهدة.
import { Maximize2, Minimize2, PictureInPicture2, RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { loadPlayer, rates, savePlayer } from '../../lib/playerPrefs';
import type { Media } from '../../lib/video';
import { timeText } from '../../lib/watch';
import { isYouTube, loadYouTube, type YTPlayer } from '../../lib/youtube';
import { usePrefs } from '../../ui/prefs';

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
}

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
  const toggle = (
    <button type="button" className="btn small wide-only" aria-pressed={theater} onClick={() => setTheater(!theater)}>
      {theater ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}{t('theater')}
    </button>
  );
  if (media.type === 'file') return <FilePlayer {...props} media={media} toggle={toggle} onTheater={() => setTheater((v) => !v)} />;
  return (
    <>
      {isYouTube(media.src) ? <YouTubePlayer {...props} /> : (
        <div className="player"><iframe src={media.src} title={props.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>
      )}
      <div className="player-tools">{toggle}</div>
    </>
  );
}

function YouTubePlayer({ media, title, resume, autoPlay, events }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(events);
  live.current = events;
  const ready = resume !== null;
  // موضع البداية يثبت عند إنشاء الإطار: تحديثه لاحقاً يعيد تحميل الفيديو.
  const start = useRef(0);
  if (ready && !box.current?.firstChild) start.current = resume;
  useEffect(() => {
    const host = box.current;
    if (!ready || !host) return;
    const frame = document.createElement('iframe');
    const query = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', origin: location.origin });
    if (start.current) query.set('start', String(start.current));
    if (autoPlay) query.set('autoplay', '1');
    frame.src = `${media.src}?${query}`;
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    host.appendChild(frame);
    let player: YTPlayer | null = null;
    let timer = 0;
    let gone = false;
    const sample = () => { if (player?.getDuration) live.current.onSample(player.getCurrentTime(), player.getDuration(), player.getPlaybackRate()); };
    loadYouTube().then((api) => {
      if (gone) return;
      player = new api.Player(frame, { events: { onStateChange: ({ data }) => {
        clearInterval(timer);
        if (data === 1) { live.current.onPlay(); sample(); timer = window.setInterval(sample, 1000); return; }
        if (!player?.getDuration) return;
        // 2 إيقاف، 0 نهاية، 3 تحميل بعد قفزة
        if (data === 2 || data === 0) { sample(); live.current.onStop(player.getCurrentTime(), player.getDuration()); }
        if (data === 3) live.current.onBreak();
        if (data === 0) live.current.onEnded();
      } } });
    }).catch((e) => console.error(e));
    return () => {
      gone = true; clearInterval(timer);
      try { player?.destroy(); } catch { /* أُزيل الإطار بالفعل */ }
      host.replaceChildren();
    };
  }, [ready, media.src, title, autoPlay]);
  return <div className="player" ref={box} />;
}

function FilePlayer({ media, title, captions, resume, autoPlay, events, onPrev, onNext, toggle, onTheater }: Props & { toggle: React.ReactNode; onTheater(): void }) {
  const { t, lang } = usePrefs();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [rate, setRate] = useState(() => loadPlayer().rate);
  const [loaded, setLoaded] = useState(false);
  const [resumed, setResumed] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const saved = loadPlayer();
    el.volume = saved.volume; el.muted = saved.muted;
    el.defaultPlaybackRate = saved.rate; el.playbackRate = saved.rate;
  }, []);
  // الاستئناف مرة واحدة، وفقط إن لم يبدأ العضو التشغيل بنفسه.
  useEffect(() => {
    const el = video.current;
    if (!el || !loaded || resume === null || done.current) return;
    done.current = true;
    if (resume > 0 && el.currentTime < 3 && resume < el.duration - 10) { el.currentTime = resume; setResumed(resume); }
  }, [loaded, resume]);

  const seek = (step: number) => { const el = video.current; if (el) el.currentTime = Math.min(Math.max(el.currentTime + step, 0), el.duration || 0); };
  const speed = (value: number) => { if (video.current) video.current.playbackRate = value; };
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const el = video.current;
    const target = e.target as HTMLElement;
    if (!el || e.ctrlKey || e.metaKey || e.altKey || target.closest('input, textarea, select, dialog, [contenteditable]')) return;
    // الأزرار والروابط والفيديو نفسه تتعامل مع المسافة والأسهم بطريقتها.
    const own = target.closest('button, a, summary, video');
    const handled: Record<string, () => void> = {
      KeyK: () => (el.paused ? void el.play() : el.pause()),
      KeyJ: () => seek(-10), KeyL: () => seek(10),
      KeyM: () => { el.muted = !el.muted; },
      KeyF: () => void (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.()),
      KeyT: onTheater,
      ...(e.shiftKey ? { KeyN: () => onNext?.(), KeyP: () => onPrev?.() } : {}),
      ...(own ? {} : {
        Space: () => (el.paused ? void el.play() : el.pause()),
        ArrowLeft: () => seek(-5), ArrowRight: () => seek(5),
        ArrowUp: () => { el.volume = Math.min(1, el.volume + 0.1); }, ArrowDown: () => { el.volume = Math.max(0, el.volume - 0.1); },
      }),
    };
    const action = handled[e.code];
    if (action) { e.preventDefault(); action(); }
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);

  if (failed) return <p className="card pad">{t('videoError')}</p>;
  return (
    <>
      <div className="player">
        <video ref={video} src={media.src} controls playsInline preload="metadata" autoPlay={autoPlay} aria-label={title}
          // ملف الترجمة من مصدر آخر يحتاج طلباً بإذن CORS.
          crossOrigin={captions ? 'anonymous' : undefined}
          onError={() => setFailed(true)}
          onLoadedMetadata={() => setLoaded(true)}
          onTimeUpdate={(e) => { const v = e.currentTarget; if (!v.paused && !v.seeking) events.onSample(v.currentTime, v.duration, v.playbackRate); }}
          onSeeking={events.onBreak}
          onPlay={events.onPlay}
          onPause={(e) => events.onStop(e.currentTarget.currentTime, e.currentTarget.duration)}
          onEnded={events.onEnded}
          onVolumeChange={(e) => savePlayer({ volume: e.currentTarget.volume, muted: e.currentTarget.muted })}
          onRateChange={(e) => { const value = e.currentTarget.playbackRate; setRate(value); savePlayer({ rate: value }); }}>
          {captions && <track kind="captions" src={captions} srcLang={lang} label={t('captions')} default />}
        </video>
      </div>
      {resumed > 0 && (
        <p className="resumed" role="status"><span>{t('resumedAt')} <bdi>{timeText(resumed)}</bdi></span>
          <button type="button" className="text-btn" onClick={() => { if (video.current) video.current.currentTime = 0; setResumed(0); }}>{t('fromStart')}</button></p>
      )}
      <div className="player-tools">
        {/* أزرار الوسائط تبقى من اليسار إلى اليمين كشريط المشغل نفسه. */}
        <span className="seek" dir="ltr">
          <button type="button" className="btn small" onClick={() => seek(-10)} aria-label={t('back10')}><RotateCcw size={16} aria-hidden /><bdi>10</bdi></button>
          <button type="button" className="btn small" onClick={() => seek(10)} aria-label={t('forward10')}><RotateCw size={16} aria-hidden /><bdi>10</bdi></button>
        </span>
        <label className="speed"><span>{t('speed')}</span>
          <select value={rate} onChange={(e) => speed(Number(e.target.value))}>{rates.map((r) => <option key={r} value={r}>{`\u200E${r}×\u200E`}</option>)}</select>
        </label>
        {document.pictureInPictureEnabled && <button type="button" className="icon-btn" aria-label={t('pip')} title={t('pip')}
          onClick={() => { const el = video.current; if (!el) return; (document.pictureInPictureElement ? document.exitPictureInPicture() : el.requestPictureInPicture()).catch((e) => console.error(e)); }}><PictureInPicture2 size={18} aria-hidden /></button>}
        {toggle}
      </div>
      <details className="shortcuts-help wide-only">
        <summary>{t('shortcuts_keys')}</summary>
        <dl>{([['K', 'playPause'], ['J / L', 'jump10'], ['← / →', 'jump5'], ['↑ / ↓', 'volume'], ['M', 'mute'], ['F', 'fullscreen'], ['T', 'theater'], ['Shift N / P', 'partMove']] as const)
          .map(([k, label]) => <div key={k}><dt><kbd dir="ltr">{k}</kbd></dt><dd>{t(label)}</dd></div>)}</dl>
      </details>
    </>
  );
}
