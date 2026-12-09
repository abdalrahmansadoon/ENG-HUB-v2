import { useEffect } from 'react';
import { useDoc } from './context';

/**
 * المزايا الجديدة تحتاج قواعد منشورة حديثة. المستند المفحوص لا وجود له،
 * لكن قراءته مسموحة في القواعد الجديدة فقط: الرفض يعني أن المنشور قديم.
 * نتذكر آخر نتيجة لأن القراءة لا تكتمل دون اتصال.
 */
function useProbe(path: string, key: string) {
  const probe = useDoc<{ id: string }>(path);
  const refused = (probe.error as { code?: string } | null)?.code === 'permission-denied';
  const confirmed = !probe.loading && !probe.error;
  useEffect(() => {
    try {
      if (confirmed) localStorage.setItem(key, '1');
      if (refused) localStorage.removeItem(key);
    } catch { /* التخزين غير متاح */ }
  }, [confirmed, refused, key]);
  let remembered = false;
  try { remembered = localStorage.getItem(key) === '1'; } catch { /* التخزين غير متاح */ }
  return { ok: confirmed || (!refused && remembered), refused };
}

export function useRules() {
  const second = useProbe('meta/r2', 'enghub.rules2');
  const third = useProbe('probe/r3', 'enghub.rules3');
  const fourth = useProbe('probe4/r4', 'enghub.rules4');
  const fifth = useProbe('probe5/r5', 'enghub.rules5');
  const sixth = useProbe('probe6/r6', 'enghub.rules6');
  const seventh = useProbe('probe7/r7', 'enghub.rules7');
  const eighth = useProbe('probe8/r8', 'enghub.rules8');
  const ninth = useProbe('probe9/r9', 'enghub.rules9');
  const tenth = useProbe('probe10/r10', 'enghub.rules10');
  const eleventh = useProbe('probe11/r11', 'enghub.rules11');
  const twelfth = useProbe('probe12/r12', 'enghub.rules12');
  const thirteenth = useProbe('probe13/r13', 'enghub.rules13');
  const fourteenth = useProbe('probe14/r14', 'enghub.rules14');
  const fifteenth = useProbe('probe15/r15', 'enghub.rules15');
  const sixteenth = useProbe('probe16/r16', 'enghub.rules16');
  const seventeenth = useProbe('probe17/r17', 'enghub.rules17');
  // كل إصدار يتضمن ما قبله.
  const rules6 = sixth.ok || seventh.ok;
  const rules5 = fifth.ok || rules6;
  const rules4 = fourth.ok || rules5;
  const rules3 = third.ok || rules4;
  return {
    rules2: second.ok || rules3, rulesOld: second.refused,
    rules3, rules3Old: third.refused,
    rules4, rules4Old: fourth.refused,
    rules5, rules5Old: fifth.refused,
    rules6, rules6Old: sixth.refused,
    rules7: seventh.ok, rules7Old: seventh.refused,
    rules8: eighth.ok || ninth.ok || tenth.ok || eleventh.ok || twelfth.ok || thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules8Old: eighth.refused,
    rules9: ninth.ok || tenth.ok || eleventh.ok || twelfth.ok || thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules9Old: ninth.refused,
    rules10: tenth.ok || eleventh.ok || twelfth.ok || thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules10Old: tenth.refused,
    rules11: eleventh.ok || twelfth.ok || thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules11Old: eleventh.refused,
    rules12: twelfth.ok || thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules12Old: twelfth.refused,
    rules13: thirteenth.ok || fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules13Old: thirteenth.refused,
    rules14: fourteenth.ok || fifteenth.ok || sixteenth.ok || seventeenth.ok, rules14Old: fourteenth.refused,
    rules15: fifteenth.ok || sixteenth.ok || seventeenth.ok, rules15Old: fifteenth.refused,
    rules16: sixteenth.ok || seventeenth.ok, rules16Old: sixteenth.refused,
    rules17: seventeenth.ok, rules17Old: seventeenth.refused,
  };
}
