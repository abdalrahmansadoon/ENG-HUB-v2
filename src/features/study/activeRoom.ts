import { useSyncExternalStore } from 'react';

/** الغرفة التي انضم إليها الطالب الآن: تبقى عند تنقله بين الصفحات (وبعد إعادة فتح التطبيق) ليظهر مؤقتها فقاعةً عائمة. */
const KEY = 'enghub.room.v1';
const listeners = new Set<() => void>();
const read = () => { try { return localStorage.getItem(KEY) || null; } catch { return null; } };
let current = read();
export const setActiveRoom = (id: string | null) => {
  current = id;
  try { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); } catch { /* التخزين غير متاح */ }
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useActiveRoom = () => useSyncExternalStore(subscribe, () => current, () => null);
