import { useDoc, useSession } from '../../data/context';
import type { ProfileInfo } from '../../data/types';

/**
 * تفاصيل ملف شخصي. الخاص يرفضه الخادم لغير صاحبه والمشرف، فنعدّ الرفض "ملفاً خاصاً" لا خطأ.
 * القواعد الأقدم لا تعرفه: لا قراءة ولا كتابة.
 */
export function useProfileInfo(uid: string) {
  const { rules8 } = useSession();
  const doc = useDoc<ProfileInfo>(rules8 ? `profileInfo/${uid}` : null);
  const hidden = (doc.error as { code?: string } | null)?.code === 'permission-denied';
  return { info: doc.data, loading: rules8 && doc.loading && !hidden, hidden, supported: rules8, error: hidden ? null : doc.error };
}
