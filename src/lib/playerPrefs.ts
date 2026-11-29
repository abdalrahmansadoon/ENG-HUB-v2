export const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export interface PlayerPrefs { volume: number; muted: boolean; rate: number; autoNext: boolean }
const KEY = 'enghub.player';
export const defaultPlayer: PlayerPrefs = { volume: 1, muted: false, rate: 1, autoNext: true };

export function normalizePlayer(raw: unknown): PlayerPrefs {
  const v = (raw ?? {}) as Partial<PlayerPrefs>;
  return {
    volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : 1,
    muted: v.muted === true,
    rate: rates.includes(v.rate as (typeof rates)[number]) ? v.rate! : 1,
    autoNext: v.autoNext !== false,
  };
}
export function loadPlayer(): PlayerPrefs {
  try { return normalizePlayer(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaultPlayer; }
}
export function savePlayer(change: Partial<PlayerPrefs>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadPlayer(), ...change })); } catch { /* التخزين غير متاح */ }
}
