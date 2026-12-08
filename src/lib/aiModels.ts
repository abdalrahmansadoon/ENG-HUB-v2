/**
 * النماذج التي يبدّل بينها الطالب. المفاتيح والتكلفة (نقاط الرصيد اليومي) تطابق MODELS في push-worker/src/ai.ts
 * (يتحقق منه اختبار)؛ الخادم وحده يعرف اسم النموذج الفعلي.
 */
export const aiModels = [
  { key: 'fast', cost: 1, vision: true, name: ['نبراس خاطف', 'Nibras Flash'], hint: ['إجابات قصيرة وسريعة، ويقرأ الصور', 'Quick, short answers; reads images'] },
  { key: 'qwen', cost: 1, name: ['نبراس ترجمان', 'Nibras Polyglot'], hint: ['خفيف ويجيد العربية والإنجليزية', 'Light, fluent in Arabic and English'] },
  { key: 'balanced', cost: 3, vision: true, name: ['نبراس', 'Nibras'], hint: ['الأنسب لمعظم الأسئلة، ويقرأ الصور', 'Best for most questions; reads images'] },
  { key: 'strong', cost: 5, name: ['نبراس برهان', 'Nibras Pro'], hint: ['للمسائل الصعبة والشرح المطوّل', 'Hard problems, long explanations'] },
] as const;
export type AiModelKey = (typeof aiModels)[number]['key'];
/** النماذج التي ترى الصور (تطابق vision في MODELS بالخادم؛ يتحقق منه اختبار). */
export const sees = (key: string) => aiModels.some((m) => m.key === key && 'vision' in m);
export const defaultModel: AiModelKey = 'balanced';
export const isModelKey = (v: unknown): v is AiModelKey => aiModels.some((m) => m.key === v);
export const modelOf = (key: string | undefined) => aiModels.find((m) => m.key === key) ?? aiModels.find((m) => m.key === defaultModel)!;
