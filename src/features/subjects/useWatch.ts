import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDoc, useSession, useStore } from '../../data/context';
import { NOW } from '../../data/store';
import type { PartState, Watch } from '../../data/types';
import { addSpan, continuous, decodeSpans, encodeSpans, mergeWatch } from '../../lib/watch';
import type { PlayerEvents } from './VideoPlayer';

const empty = (subjectId: string): Watch => ({ id: '', subjectId, parts: {}, views: 0, at: 0 });
const SAVE_EVERY = 20_000;

function readLocal(key: string, subjectId: string): Watch {
  try { return { ...empty(subjectId), ...JSON.parse(localStorage.getItem(key) ?? '{}') }; } catch { return empty(subjectId); }
}

/**
 * متابعة المشاهدة: تُحفظ في المتصفح دائماً، وتتزامن مع قاعدة البيانات حين تدعمها القواعد.
 * تُحتسب الفترات التي شُغّلت فعلاً فقط، فلا يكفي فتح الصفحة ولا القفز إلى النهاية.
 */
export function useWatch(itemId: string, subjectId: string) {
  const store = useStore();
  const { user, rules4 } = useSession();
  const path = `users/${user.uid}/watch/${itemId}`;
  const key = `enghub.watch.v1:${user.uid}:${itemId}`;
  const remote = useDoc<Watch>(rules4 ? path : null);
  const [local, setLocal] = useState(() => readLocal(key, subjectId));
  const merged = useMemo(() => (remote.data ? mergeWatch(local, remote.data) : local), [local, remote.data]);
  // لا ننتظر الخادم إلى الأبد قبل الاستئناف.
  const [waited, setWaited] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setWaited(true), 2500); return () => clearTimeout(timer); }, []);
  const known = !rules4 || !remote.loading || waited || !navigator.onLine;

  const state = useRef(merged);
  const dirty = useRef(false);
  if (!dirty.current) state.current = merged;
  else if (remote.data) state.current = mergeWatch(state.current, remote.data);
  const last = useRef<{ part: string; pos: number; wall: number } | null>(null);
  const counted = useRef(false);
  const saved = useRef(Date.now());

  const flush = useCallback(() => {
    if (!dirty.current) return;
    dirty.current = false;
    saved.current = Date.now();
    const next = { ...state.current, at: Date.now() };
    setLocal(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* التخزين غير متاح */ }
    // الحفظ يجري في الخلفية: فشله لا يقاطع المشاهدة.
    if (rules4) store.set(path, { subjectId, parts: next.parts, views: next.views, at: NOW }).catch((e) => console.error(e));
  }, [key, path, rules4, store, subjectId]);

  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush); flush(); };
  }, [flush]);

  /** دوال المشغل لجزء معين. */
  const events = (partId: string, onEnded: () => void): PlayerEvents => {
    const record = (pos: number, dur: number, rate: number) => {
      if (!Number.isFinite(pos) || !(dur > 0) || !Number.isFinite(dur)) return;
      const now = Date.now();
      const before = last.current;
      const old: PartState = state.current.parts[partId] ?? { pos: 0, dur: 0, seen: '', at: 0 };
      let seen = old.seen;
      if (before?.part === partId && continuous(before.pos, pos, now - before.wall, rate)) seen = encodeSpans(addSpan(decodeSpans(old.seen), before.pos, pos));
      // نحتفظ بالموضع السابق حتى تتقدم ثانية على الأقل، كي لا يضيع الكسر في التقريب.
      if (!before || before.part !== partId || pos - before.pos >= 1 || pos < before.pos) last.current = { part: partId, pos, wall: now };
      state.current = { ...state.current, parts: { ...state.current.parts, [partId]: { pos: Math.floor(pos), dur: Math.round(dur), seen, at: now } } };
      dirty.current = true;
    };
    return {
      onSample(pos, dur, rate) { record(pos, dur, rate); if (Date.now() - saved.current > SAVE_EVERY) flush(); else if (Date.now() - saved.current > 4000) setLocal({ ...state.current }); },
      onBreak() { last.current = null; },
      onPlay() {
        saved.current = Date.now();
        if (counted.current) return;
        counted.current = true;
        state.current = { ...state.current, views: state.current.views + 1 };
        dirty.current = true;
      },
      onStop(pos, dur) { record(pos, dur, 2); last.current = null; flush(); },
      onEnded() { flush(); onEnded(); },
    };
  };
  return { watch: merged, known, events };
}
