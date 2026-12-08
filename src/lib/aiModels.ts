/**
 * النماذج التي يبدّل بينها الطالب. المفاتيح والتكلفة (نقاط الرصيد اليومي) تطابق MODELS في push-worker/src/ai.ts
 * (يتحقق منه اختبار)؛ الخادم وحده يعرف اسم النموذج الفعلي.
 */
export const aiModels = [
  { key: 'fast', cost: 1, vision: true, name: ['سريع', 'Fast'], hint: ['إجابات قصيرة وسريعة', 'Quick, short answers'] },
  { key: 'qwen', cost: 1, name: ['متعدد اللغات', 'Multilingual'], hint: ['خفيف ويفهم العربية', 'Light, good with Arabic'] },
  { key: 'balanced', cost: 3, vision: true, name: ['متوازن', 'Balanced'], hint: ['الأنسب لمعظم الأسئلة', 'Best for most questions'] },
  { key: 'strong', cost: 5, name: ['الأقوى', 'Strongest'], hint: ['للمسائل الصعبة والشرح المطوّل', 'Hard problems, long explanations'] },
] as const;
export type AiModelKey = (typeof aiModels)[number]['key'];
/** النماذج التي ترى الصور (تطابق vision في MODELS بالخادم؛ يتحقق منه اختبار). */
export const sees = (key: string) => aiModels.some((m) => m.key === key && 'vision' in m);
export const defaultModel: AiModelKey = 'balanced';
export const isModelKey = (v: unknown): v is AiModelKey => aiModels.some((m) => m.key === v);
export const modelOf = (key: string | undefined) => aiModels.find((m) => m.key === key) ?? aiModels.find((m) => m.key === defaultModel)!;
