/** الجزء المستخدم من واجهة مشغل يوتيوب الرسمية. */
export interface YTPlayer {
  getCurrentTime(): number; getDuration(): number; getPlaybackRate(): number; seekTo(s: number, allow: boolean): void; destroy(): void;
  playVideo(): void; pauseVideo(): void; setPlaybackRate(r: number): void; mute(): void; unMute(): void; isMuted(): boolean;
  setVolume(v: number): void; getVolume(): number; getVideoLoadedFraction(): number; getPlayerState(): number;
}
export interface YTApi { Player: new (el: HTMLIFrameElement, options: { events: { onStateChange(e: { data: number }): void; onReady?(): void; onError?(e: { data: number }): void } }) => YTPlayer }
type Host = Window & { YT?: Partial<YTApi>; onYouTubeIframeAPIReady?: () => void };

let loading: Promise<YTApi> | null = null;
/** تُحمّل من يوتيوب عند أول فيديو يوتيوب فقط. إن تعذرت يعمل الفيديو دون حفظ الموضع. */
export function loadYouTube(): Promise<YTApi> {
  return (loading ??= new Promise<YTApi>((resolve, reject) => {
    const host = window as Host;
    if (host.YT?.Player) { resolve(host.YT as YTApi); return; }
    const before = host.onYouTubeIframeAPIReady;
    host.onYouTubeIframeAPIReady = () => { before?.(); resolve(host.YT as YTApi); };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { loading = null; script.remove(); reject(new Error('youtube-api')); };
    document.head.appendChild(script);
  }));
}
export const isYouTube = (src: string) => new URL(src).hostname === 'www.youtube-nocookie.com';
