// مشغل الفيديو: واجهته (PlayerShell) من تصميم التطبيق فوق ملف الفيديو أو يوتيوب.
// يستدعي PlayerEvents ليستمر حفظ الموضع ونسبة المشاهدة. درايف وفيميو لا يسمحان بالتحكم فيبقى مشغلهما.
import { Maximize2, Minimize2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadPlayer, savePlayer } from '../../lib/playerPrefs';
import type { Media } from '../../lib/video';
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
}
const blank = { playing: false, ended: false, time: 0, duration: 0, buffered: 0, rate: 1, volume: 1, muted: false };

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
  if (media.type === 'file') return <FilePlayer {...props} media={media} toggle={toggle} onTheater={onTheater} />;
  if (isYouTube(media.src)) return <><YouTubePlayer {...props} onTheater={onTheater} />{<div className="player-tools">{toggle}</div>}</>;
  return (
    <>
      <div className="player"><iframe src={media.src} title={props.title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" /></div>
      <div className="player-tools">{toggle}</div>
    </>
  );
}

function YouTubePlayer({ media, title, resume, autoPlay, events, onPrev, onNext, onTheater }: Props & { onTheater(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef(events);
  live.current = events;
  const yt = useRef<YTPlayer | null>(null);
  const [state, setState] = useState(blank);
  // إن تعذر التحكم (المكتبة محجوبة أو الفيديو لا يسمح بالتضمين المخصص) يعود مشغل يوتيوب الأصلي بدل شاشة ميتة.
  const [native, setNative] = useState(false);
  const ready = resume !== null && !native;
  // موضع البداية يثبت عند إنشاء الإطار: تحديثه لاحقاً يعيد تحميل الفيديو.
  const start = useRef(0);
  if (ready && !box.current?.firstChild) start.current = resume;
  useEffect(() => {
    const host = box.current;
    if (!ready || !host) return;
    const frame = document.createElement('iframe');
    // controls=0: نخفي أدوات يوتيوب ونرسم أدواتنا فوق الفيديو.
    const query = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0', origin: location.origin, controls: '0', disablekb: '1', fs: '0', iv_load_policy: '3', modestbranding: '1' });
    if (start.current) query.set('start', String(start.current));
    if (autoPlay) query.set('autoplay', '1');
    frame.src = `${media.src}?${query}`;
    frame.title = title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    host.appendChild(frame);
    let player: YTPlayer | null = null;
    let timer = 0;
    let poll = 0;
    let gone = false;
    let alive = false;
    const giveUp = window.setTimeout(() => { if (!alive && !gone) setNative(true); }, 8000);
    const read = (ended = false) => {
      if (!player?.getDuration) return;
      setState({ playing: player.getPlayerState() === 1, ended, time: player.getCurrentTime(), duration: player.getDuration(), buffered: player.getVideoLoadedFraction(),
        rate: player.getPlaybackRate(), volume: player.getVolume() / 100, muted: player.isMuted() });
    };
    const sample = () => { if (player?.getDuration) live.current.onSample(player.getCurrentTime(), player.getDuration(), player.getPlaybackRate()); };
    loadYouTube().then((api) => {
      if (gone) return;
      player = new api.Player(frame, { events: {
        onError: () => { if (!gone) setNative(true); },
        onReady: () => { alive = true; clearTimeout(giveUp); yt.current = player; const saved = loadPlayer(); player!.setVolume(saved.volume * 100); if (saved.muted) player!.mute(); player!.setPlaybackRate(saved.rate); read(); poll = window.setInterval(() => read(), 250); },
        onStateChange: ({ data }) => {
          clearInterval(timer); read(data === 0);
          if (data === 1) { live.current.onPlay(); sample(); timer = window.setInterval(sample, 1000); return; }
          if (!player?.getDuration) return;
          // 2 إيقاف، 0 نهاية، 3 تحميل بعد قفزة
          if (data === 2 || data === 0) { sample(); live.current.onStop(player.getCurrentTime(), player.getDuration()); }
          if (data === 3) live.current.onBreak();
          if (data === 0) live.current.onEnded();
        },
      } });
    }).catch((e) => { console.error(e); if (!gone) setNative(true); });
    return () => {
      gone = true; clearTimeout(giveUp); clearInterval(timer); clearInterval(poll); yt.current = null;
      try { player?.destroy(); } catch { /* أُزيل الإطار بالفعل */ }
      host.replaceChildren();
    };
  }, [ready, media.src, title, autoPlay]);
  const api: PlayerApi = {
    ...state,
    play: () => yt.current?.playVideo(), pause: () => yt.current?.pauseVideo(),
    seek: (to) => { live.current.onBreak(); yt.current?.seekTo(to, true); setState((s) => ({ ...s, time: to })); },
    setRate: (r) => { yt.current?.setPlaybackRate(r); savePlayer({ rate: r }); },
    setVolume: (v) => { yt.current?.setVolume(v * 100); savePlayer({ volume: v }); },
    setMuted: (m) => { if (m) yt.current?.mute(); else yt.current?.unMute(); savePlayer({ muted: m }); },
  };
  if (native) return <div className="player"><iframe src={`${media.src}?rel=0&playsinline=1${start.current ? `&start=${start.current}` : ''}`} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>;
  return <PlayerShell api={api} onTheater={onTheater} onPrev={onPrev} onNext={onNext} className="pl-yt"><div className="pl-yt-host" ref={box} /></PlayerShell>;
}

function FilePlayer({ media, title, captions, resume, autoPlay, events, onPrev, onNext, toggle, onTheater }: Props & { toggle: React.ReactNode; onTheater(): void }) {
  const { t, lang } = usePrefs();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [resumed, setResumed] = useState(0);
  const [state, setState] = useState(blank);
  const [cc, setCc] = useState(!!captions);
  const done = useRef(false);
  const read = useCallback(() => {
    const el = video.current;
    if (!el) return;
    const end = el.buffered.length ? el.buffered.end(el.buffered.length - 1) : 0;
    setState({ playing: !el.paused && !el.ended, ended: el.ended, time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0,
      buffered: el.duration ? end / el.duration : 0, rate: el.playbackRate, volume: el.volume, muted: el.muted });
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

  const api: PlayerApi = {
    ...state,
    play: () => void video.current?.play(), pause: () => video.current?.pause(),
    seek: (to) => { if (video.current) video.current.currentTime = to; },
    setRate: (r) => { if (video.current) video.current.playbackRate = r; },
    setVolume: (v) => { if (video.current) video.current.volume = v; },
    setMuted: (m) => { if (video.current) video.current.muted = m; },
    pip: () => { const el = video.current; if (el) (document.pictureInPictureElement ? document.exitPictureInPicture() : el.requestPictureInPicture()).catch((e) => console.error(e)); },
    captions: captions ? { on: cc, toggle: () => setCc((v) => !v) } : undefined,
  };

  if (failed) return <p className="card pad">{t('videoError')}</p>;
  return (
    <>
      <PlayerShell api={api} onTheater={onTheater} onPrev={onPrev} onNext={onNext}>
        <video ref={video} src={media.src} playsInline preload="metadata" autoPlay={autoPlay} aria-label={title}
          // ملف الترجمة من مصدر آخر يحتاج طلباً بإذن CORS.
          crossOrigin={captions ? 'anonymous' : undefined}
          onError={() => setFailed(true)}
          onLoadedMetadata={() => { setLoaded(true); read(); }}
          onDurationChange={read} onProgress={read} onPlaying={read} onWaiting={read} onSeeked={read}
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
