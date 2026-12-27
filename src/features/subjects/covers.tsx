import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../../data/context';
import type { Subject } from '../../data/types';
import { SubjectIcon } from '../../ui/icons';

/** صور المقررات والمفضلة تُحفظ على جهاز العضو وحده (دون قواعد جديدة): مفتاح لكل عضو، وحدث لمزامنة الصفحات المفتوحة. */
const EVENT = 'enghub:g1-local';
function read<T>(key: string, empty: T): T {
  try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return v ?? empty; } catch { return empty; }
}
function useLocal<T>(name: string, empty: T): [T, (next: T) => boolean] {
  const { user } = useSession();
  const key = `enghub.${name}:${user.uid}`;
  const [value, setValue] = useState<T>(() => read(key, empty));
  useEffect(() => {
    const sync = () => setValue(read(key, empty));
    addEventListener(EVENT, sync); addEventListener('storage', sync);
    return () => { removeEventListener(EVENT, sync); removeEventListener('storage', sync); };
    // empty ثابت لكل استدعاء
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const save = useCallback((next: T) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { return false; }
    dispatchEvent(new Event(EVENT));
    return true;
  }, [key]);
  return [value, save];
}

const noCovers: Record<string, string> = {};
export function useCovers() {
  const [covers, save] = useLocal<Record<string, string>>('covers', noCovers);
  const set = (id: string, url: string) => save({ ...covers, [id]: url });
  const reset = (id: string) => { const { [id]: _gone, ...rest } = covers; return save(rest); };
  return { covers, set, reset };
}

const noFavs: string[] = [];
export function useFavs() {
  const [favs, save] = useLocal<string[]>('favs', noFavs);
  const toggle = (id: string) => save(favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id]);
  return { favs: new Set(favs), toggle };
}

/** غلاف المقرر: صورة العضو إن اختارها، وإلا لوح بلون المقرر برسم أيقونته. */
export function Cover({ subject, url, tone }: { subject: Subject; url?: string; tone: number }) {
  return (
    <span className={`g1-cover tone-${tone}`} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" /> : <SubjectIcon name={subject.icon} size={64} />}
      {!url && subject.nameEn && <bdi className="g1-code mono" dir="ltr">{subject.nameEn.toUpperCase()}</bdi>}
    </span>
  );
}
