import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createLocalStore } from '../src/data/localStore';
import { EVERY, due, lastSync, planFor, prefetch } from '../src/lib/offline';

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
beforeEach(() => { vi.stubGlobal('localStorage', memory()); vi.stubGlobal('navigator', { onLine: true }); });

describe('التحميل المسبق للعمل دون إنترنت', () => {
  it('العضو يحمّل مهامه بالاستعلام المسموح له، والمشرف كلها', () => {
    expect(planFor('sara', false).find((p) => p.path === 'tasks')?.options).toEqual({ where: ['audience', 'array-contains-any', ['all', 'sara']] });
    expect(planFor('boss', true).find((p) => p.path === 'tasks')?.options).toEqual({});
    expect(planFor('sara', false).filter((p) => p.path.startsWith('users/sara/')).length).toBeGreaterThan(5);
  });
  it('لا يتكرر قبل يوم، ولا دون اتصال، ويقبل الإجبار', async () => {
    const store = createLocalStore(() => ({ 'subjects/s1': { name: 'x' }, 'rooms/general': { name: 'g' }, 'rooms/general/messages/m1': { text: 'a', createdAt: 1 } }));
    const spy = vi.spyOn(store, 'list');
    expect(await prefetch(store, 'sara', false)).toBeGreaterThan(0);
    expect(lastSync('sara')).toBeGreaterThan(0);
    const calls = spy.mock.calls.length;
    expect(await prefetch(store, 'sara', false)).toBe(0);
    expect(spy.mock.calls.length).toBe(calls);
    expect(due('sara', Date.now() + EVERY + 1)).toBe(true);
    expect(await prefetch(store, 'sara', false, true)).toBeGreaterThan(0);
    vi.stubGlobal('navigator', { onLine: false });
    expect(await prefetch(store, 'sara', false, true)).toBe(0);
  });
  it('مجموعة ترفضها القواعد لا توقف البقية', async () => {
    const store = createLocalStore(() => ({}));
    const real = store.list.bind(store);
    store.list = async (path, options) => { if (path === 'profiles') throw new Error('permission-denied'); return real(path, options); };
    expect(await prefetch(store, 'sara', false, true)).toBeGreaterThan(5);
  });
});
