export interface Lecturer { id: string; name: string; bio: string; photo: string }
export interface Subject {
  id: string; name: string; nameEn: string; icon: string; order: number; year: string; term: string;
  description?: string;
  /** بترتيب العرض */
  lecturers?: Lecturer[];
}

export type ItemCategory = 'lectures' | 'sheets' | 'exams' | 'resources';
export interface Item {
  id: string; subjectId: string; category: ItemCategory; title: string; url: string;
  /** اسم الدكتور أو المجلد، اختياري */
  group: string; createdAt: number;
  // الحقول التالية اختيارية: المحتوى الأقدم لا يحملها.
  description?: string; number?: number; lecturerId?: string;
  /** أجزاء المحاضرة. رابط `url` يبقى رابط الجزء الأول. */
  parts?: VideoPart[];
  files?: Attachment[];
  /** نسبة المشاهدة المطلوبة للاكتمال */
  required?: number;
  /** فهرس الفصول بالثواني، يكتبه المشرف */
  chapters?: { at: number; title: string }[];
}
export interface VideoPart { id: string; title: string; url: string; captions?: string }
/** ما شوهد من جزء واحد: آخر موضع ومدة الفيديو بالثواني، والفترات التي شوهدت فعلاً "0-35,120-300". */
export interface PartState { pos: number; dur: number; seen: string; at: number }
/** متابعة مشاهدة محاضرة، خاصة بصاحبها. المعرف هو معرف المحتوى. */
export interface Watch { id: string; subjectId: string; parts: Record<string, PartState>; views: number; at: number }
/** بلاغ عن مشكلة في فيديو أو ملف، يقرؤه المشرف. */
export interface Report { id: string; itemId: string; subjectId: string; part: string; text: string; uid: string; name: string; createdAt: number }
export interface Progress { id: string; subjectId: string; at: number }

export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export interface Attachment { name: string; url: string }

export interface Task {
  id: string; title: string; details: string; subjectId: string;
  /** YYYY-MM-DD */
  dueDate: string;
  /** ['all'] أو قائمة معرفات الأعضاء */
  audience: string[];
  createdBy: string; createdAt: number;
  // الحقول التالية اختيارية: المهام الأقدم لا تحملها.
  priority?: Priority; startDate?: string; links?: Attachment[];
  /** محاضرة أو ملف مرتبط، واختبار مرتبط */
  itemId?: string; quizId?: string;
  criteria?: string;
  /** تتطلب تسليم حل يراجعه المشرف */
  review?: boolean;
  noComments?: boolean; noResubmit?: boolean; cancelled?: boolean;
  /** يجمع نسخ المهمة المتكررة */
  seriesId?: string;
  /** مهمة خاصة محفوظة عند صاحبها وحده */
  personal?: boolean; done?: boolean; doneAt?: number;
  /** وقت آخر تغيير للموعد، لإشعار أصحاب المهمة */
  dueChangedAt?: number;
}
export type ResponseStatus = 'accepted' | 'declined' | 'done' | 'submitted' | 'review' | 'rejected';
export interface TaskResponse {
  id: string; status: ResponseStatus; name: string; updatedAt: number;
  startedAt?: number;
  /** رقم آخر نسخة مسلّمة */
  version?: number; submittedAt?: number;
  reviewedBy?: string; reviewedAt?: number;
}
/** نسخة تسليم لا تتغير. يضيف المشرف إليها نتيجة مراجعته. */
export interface Submission {
  id: string; version: number; text: string; urls: string[]; names: string[]; link: string; at: number;
  verdict?: 'review' | 'done' | 'rejected'; reviewNote?: string; reviewedBy?: string; reviewedAt?: number;
}
export interface Comment { id: string; uid: string; name: string; text: string; createdAt: number }

export interface Profile { id: string; name: string; photoURL: string }
/** بريد العضو ومزود دخوله وأول ظهور وآخر ظهور. يكتبه صاحبه ويقرؤه من يدير الأعضاء. */
export interface Account { id: string; email: string; googleEmail: string; providers: string[]; firstSeen: number; lastSeen: number }
/** استعمال يوم واحد بالثواني، موزعاً على أقسام الموقع. معرفه تاريخ اليوم. */
export interface DayUse { id: string; seconds: number; opens: number; home: number; subjects: number; tasks: number; chat: number; quizzes: number; study: number; other: number; at: number }
/** تفاصيل الملف الشخصي. غياب المستند يعني ملفاً عاماً فارغاً. */
export interface ProfileInfo { id: string; bio: string; section: string; visibility: 'public' | 'private' }

export interface Message {
  id: string; uid: string; name: string; text: string; imageUrl: string; replyTo: string; createdAt: number;
  replyId?: string; fileUrl?: string; fileName?: string;
  /** رابط داخلي لمهمة أو محاضرة أو اختبار شوركت في المحادثة */
  ref?: string; refTitle?: string;
  forwarded?: boolean; editedAt?: number;
  /** تفاعل واحد لكل عضو، والفارغ يعني أنه أزاله */
  reactions?: Record<string, string>;
  /** لم يؤكد الخادم استلامها بعد (محلي، لا يُحفظ) */
  pending?: boolean;
  /** نسخة محذوفة لدى الجميع، يراها مشرف الشات فقط (محلي، من سلة الغرفة) */
  trash?: boolean; deletedBy?: string; deletedByName?: string; deletedAt?: number;
}
/** مثبتة واحدة لكل محادثة */
export interface Pin { pinId?: string; pinText?: string; pinName?: string }
export interface Room extends Pin { id: string; locked?: boolean }
/** محادثة خاصة أو مجموعة، لا يقرؤها إلا أعضاؤها */
export interface Chat extends Pin {
  id: string; type: 'dm' | 'group'; name: string; photoURL: string; members: string[]; admins: string[];
  createdBy: string; createdAt: number;
  /** آخر رسالة قرأها كل عضو (وقتها بالملي ثانية) */
  reads: Record<string, number>;
}
/** حالة العضو الخاصة في الشات */
export interface ChatState { id: string; since: number; read: Record<string, number>; muted: string[]; pinned: string[]; archived: string[] }
/** بلاغ عن رسالة. معرفه معرف الرسالة. */
export interface ChatReport {
  messageId: string; fileUrl?: string; fileName?: string;
  id: string; kind: 'room' | 'chat'; chatId: string; authorId: string; authorName: string; text: string; imageUrl: string;
  reason: string; uid: string; name: string; createdAt: number;
}
export interface Mute { id: string; name: string }

export type QuestionType = 'single' | 'multi' | 'truefalse' | 'short' | 'long' | 'numeric' | 'file';
export interface Question {
  text: string; imageUrl: string; options: string[];
  // اختيارية: أسئلة الاختبارات الأقدم اختيار واحد بدرجة واحدة.
  type?: QuestionType; marks?: number; code?: string; level?: 'easy' | 'medium' | 'hard'; tags?: string[];
}
export type QuizMode = 'exam' | 'practice' | 'assignment';
/** متى يقرأ الطالب الإجابات الصحيحة: بعد التسليم، أو بعد موعد الإغلاق، أو لا يقرؤها. */
export type Reveal = 'submit' | 'end' | 'never';
export interface Quiz {
  id: string; title: string; subjectId: string; kind: 'mcq' | 'pdf'; pdfUrl: string;
  questions: Question[]; published: boolean; createdAt: number;
  // الحقول التالية اختيارية: الاختبارات الأقدم لا تحملها.
  description?: string; itemIds?: string[]; mode?: QuizMode;
  /** بالدقائق، و0 دون مؤقت */
  duration?: number;
  /** بالملي ثانية، و0 دون حد */
  opensAt?: number; closesAt?: number;
  attempts?: number; shuffle?: boolean; reveal?: Reveal;
  /** درجة النجاح بالنسبة المئوية، و0 دونها */
  pass?: number;
  /** الدرجة الكلية */
  total?: number;
  /** عدد الإجابات المطلوبة في المحاولة */
  count?: number;
  /** الأسئلة في private/paper حتى لا تُقرأ قبل فتح الاختبار أو بدء المؤقت */
  guarded?: boolean;
}
/** رقم الاختيار، أو قناع الاختيارات، أو نص. -1 أو نص فارغ: دون إجابة. */
export type Answer = number | string;
export interface AnswerKey { id: string; answers: Answer[]; explanations?: string[]; tolerance?: number[] }
export interface QuizPaper { id: string; questions: Question[]; pdfUrl?: string }
/** تصحيح المشرف: درجة لكل سؤال. */
export interface Grade { marks: number[]; earned: number; note: string; by: string }
export interface Attempt {
  id: string; name: string; answers: Answer[]; submittedAt?: number;
  /** رقم المحاولة، ويغيب في الأولى */
  n?: number;
  startedAt?: number; savedAt?: number;
  /** مرات مغادرة الصفحة أثناء الاختبار */
  leaves?: number;
  /** ملفات الحل، وslots رقم سؤال كل ملف */
  urls?: string[]; names?: string[]; slots?: number[];
  grade?: Grade; gradedAt?: number;
}

/* بيانات المذاكرة خاصة بصاحبها: users/{uid}/… */
export type SessionStatus = 'planned' | 'done' | 'skipped';
export interface StudySession {
  id: string; subjectId: string; taskId: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm أو فارغ */
  start: string;
  /** بالدقائق */
  planned: number; actual: number;
  goal: string; notes: string; status: SessionStatus;
  /** سجلها مؤقت التركيز */
  timer?: boolean;
  createdAt: number;
}
export interface Goal { text: string; done: boolean }
/** أهداف يوم واحد. المعرف هو التاريخ. */
export interface DayGoals { id: string; date: string; items: Goal[] }
export interface PlannerSettings { id: string; target: number; rest: number[] }
export interface Note {
  id: string; title: string; body: string; subjectId: string; itemId: string;
  tags: string[]; images: string[]; createdAt: number; updatedAt: number;
  /** ثانية الفيديو التي كُتبت عندها الملاحظة (قواعد r11) */
  at?: number;
}
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface Deck { id: string; name: string; subjectId: string; createdAt: number }
export interface Review { at: number; rating: number }
export interface Card {
  id: string; deckId: string; front: string; back: string; image: string; tags: string[]; difficulty: Difficulty;
  ease: number;
  /** الأيام حتى المراجعة التالية */
  interval: number;
  due: string; reviews: number; lapses: number; reviewedAt?: number; history: Review[]; createdAt: number;
  /** محاضرة المصدر (قواعد r14) */
  itemId?: string;
}
export type AnnouncementKind = 'news' | 'date' | 'subject' | 'exam' | 'schedule';
export interface Announcement {
  id: string; title: string; body: string; kind: AnnouncementKind;
  /** تاريخ الحدث، أو فارغ */
  date: string;
  subjectId: string; pinned: boolean; createdBy: string; createdAt: number;
}

/* الأعضاء والصلاحيات */
export type Perm = 'content' | 'tasks' | 'quizzes' | 'announce' | 'chat' | 'members';
export type MemberStatus = 'pending' | 'active' | 'suspended';
/** حالة عضو، معرفها معرفه. غيابها يعني عضواً عادياً حين لا تُشترط الموافقة. */
export interface Member { id: string; status: MemberStatus; name: string; email: string; at: number; by: string }
/** صلاحيات المشرف المساعد. subjects الفارغة تعني كل المواد. */
export interface Staff { id: string; name: string; perms: Perm[]; subjects: string[]; at: number; by: string }
/** ضبط المساعد الذكي من الإدارة. غيابه = كل شيء مفعّل بالحدود الافتراضية. */
export interface AiSettings { id: string; enabled: boolean; models: string[]; perUser: number; total: number; notice: string; at: number; by: string }
export interface AccessSettings { id: string; approval: boolean; at: number; by: string }
export const logActions = [
  'member.activate', 'member.suspend', 'member.remove', 'staff.save', 'staff.remove', 'access.on', 'access.off',
  'subject.save', 'subject.delete', 'item.save', 'item.delete', 'task.save', 'task.delete', 'task.review',
  'quiz.save', 'quiz.publish', 'quiz.unpublish', 'quiz.delete', 'quiz.grade', 'announce.save', 'announce.delete',
  'chat.lock', 'chat.unlock', 'chat.mute', 'chat.unmute', 'chat.delete', 'report.resolve',
] as const;
export type LogAction = (typeof logActions)[number];
export interface LogEntry { id: string; by: string; name: string; action: LogAction; label: string; at: number }
