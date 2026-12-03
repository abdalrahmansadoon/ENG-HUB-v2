export const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const;
export const rateMin = 0.25, rateMax = 3;
export interface PlayerPrefs { volume: number; muted: boolean; rate: number; autoNext: boolean }
const KEY = 'enghub.player';
export const defaultPlayer: PlayerPrefs = { volume: 1, muted: false, rate: 1, autoNext: true };

export function normalizePlayer(raw: unknown): PlayerPrefs {
  const v = (raw ?? {}) as Partial<PlayerPrefs>;
  return {
    volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : 1,
    muted: v.muted === true,
    rate: typeof v.rate === 'number' && v.rate >= rateMin && v.rate <= rateMax ? Math.round(v.rate * 100) / 100 : 1,
    autoNext: v.autoNext !== false,
  };
}
export function loadPlayer(): PlayerPrefs {
  try { return normalizePlayer(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return defaultPlayer; }
}
export function savePlayer(change: Partial<PlayerPrefs>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadPlayer(), ...change })); } catch { /* التخزين غير متاح */ }
}
