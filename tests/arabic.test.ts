import { describe, expect, it } from 'vitest';
import { fixArabic } from '../src/lib/arabic';

describe('fixArabic', () => {
  it('يترك النص العادي كما هو', () => { expect(fixArabic('مرحبا Hello 123')).toBe('مرحبا Hello 123'); });
  it('يعيد العربية المعكوسة المشكّلة إلى ترتيبها', () => { expect(fixArabic('ﺔﺳﺪﻨﻫ')).toBe('هندسة'); });
  it('يحفظ الأرقام اللاتينية متصلة', () => { expect(fixArabic('12 ﺔﺳﺪﻨﻫ')).toBe('هندسة 12'); });
});
