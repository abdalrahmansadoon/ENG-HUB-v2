import { useMemo } from 'react';
import { useDoc, useSession } from '../../data/context';
import type { AiSettings } from '../../data/types';
import { aiConfigured } from '../../lib/ai';
import { aiModels, type AiModelKey } from '../../lib/aiModels';

/**
 * ضبط الإدارة للمساعد كما يراه الطالب. بلا القواعد 16 أو بلا مستند يبقى الافتراضي: مفعّل بكل النماذج.
 * الخادم يطبّق الضبط نفسه، فهذا للعرض فقط (إخفاء الزر والنماذج).
 */
export function useAiSettings() {
  const { rules16 } = useSession();
  const doc = useDoc<AiSettings>(aiConfigured && rules16 ? 'settings/ai' : null);
  return useMemo(() => {
    const d = doc.data;
    const models = (d && Array.isArray(d.models) ? aiModels.filter((m) => d.models.includes(m.key)) : [...aiModels]) as (typeof aiModels)[number][];
    return {
      loading: doc.loading, error: doc.error,
      enabled: aiConfigured && d?.enabled !== false && models.length > 0,
      models, has: (key: string) => models.some((m) => m.key === key),
      first: (prefer: AiModelKey): AiModelKey => (models.some((m) => m.key === prefer) ? prefer : models[0]?.key ?? prefer),
      perUser: typeof d?.perUser === 'number' ? d.perUser : null, total: typeof d?.total === 'number' ? d.total : null,
      notice: d?.notice ?? '', raw: d ?? null,
    };
  }, [doc.data, doc.loading, doc.error]);
}
