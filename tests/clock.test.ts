import { afterEach, describe, expect, it } from 'vitest';
import { formatTime, setClock } from '../src/lib/dates';

const at = new Date(2026, 0, 5, 15, 30).getTime();
afterEach(() => setClock('12'));
describe('formatTime', () => {
  it('12 ساعة افتراضياً', () => { expect(formatTime(at, 'en')).toMatch(/3:30\s?pm/i); expect(formatTime(at, 'ar')).toMatch(/3:30/); expect(formatTime(at, 'ar')).not.toMatch(/15/); });
  it('24 ساعة عند الاختيار', () => { setClock('24'); expect(formatTime(at, 'en')).toBe('15:30'); });
});
