import { useEffect } from 'react';

/**
 * لوحة مفاتيح الهاتف تقصّ منطقة الرؤية، وبعض المتصفحات (iOS) لا تُصغّر الصفحة معها.
 * نقيس visualViewport ونكتب ارتفاعه وإزاحته في متغيرين يعتمد عليهما تخطيط المساعد فيبقى مربع الكتابة ظاهراً.
 */
export function useKeyboardViewport() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const apply = () => {
      if (vv.scale > 1.01) return; // تكبير بالأصابع ليس لوحة مفاتيح
      root.style.setProperty('--ai-vh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--ai-top', `${Math.round(vv.offsetTop)}px`);
      // لوحة المفاتيح مفتوحة: نوفر مساحة (نخفي الملاحظات ونلغي هامش الشريط السفلي).
      root.classList.toggle('ai-kb', window.innerHeight - vv.height > 120);
      // iOS يمرّر الصفحة نفسها حين تظهر اللوحة؛ نعيدها فيبقى الشريط العلوي في مكانه.
      if (vv.offsetTop > 0 && !document.querySelector('dialog[open]')) window.scrollTo(0, 0);
    };
    apply();
    vv.addEventListener('resize', apply); vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply); vv.removeEventListener('scroll', apply);
      root.style.removeProperty('--ai-vh'); root.style.removeProperty('--ai-top'); root.classList.remove('ai-kb');
    };
  }, []);
}
