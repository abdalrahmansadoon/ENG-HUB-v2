/** واجهة واحدة للبيانات، لها تنفيذان: Firestore والوضع التجريبي المحلي. */
export const NOW = '__server_now__';

export interface QueryOptions {
  /** مع createdAt يُمرَّر الوقت رقماً بالملي ثانية */
  where?: [field: string, op: '==' | '>=' | '>' | 'array-contains-any', value: unknown];
  orderBy?: [field: string, dir: 'asc' | 'desc'];
  limit?: number;
  /** يضيف pending لما لم يؤكده الخادم بعد */
  pending?: boolean;
  /** عدد مرات إعادة الاشتراك بعد رفضه، لمستند أُنشئ للتو ولم يبلغ الخادم */
  retry?: number;
}
export type Data = Record<string, unknown>;
export type Doc = Data & { id: string };

export interface Store {
  watch(path: string, options: QueryOptions, next: (docs: Doc[]) => void, error: (e: Error) => void): () => void;
  watchDoc(path: string, next: (doc: Doc | null) => void, error: (e: Error) => void): () => void;
  list(path: string, options?: QueryOptions): Promise<Doc[]>;
  newId(): string;
  add(path: string, data: Data): Promise<string>;
  set(path: string, data: Data): Promise<void>;
  update(path: string, data: Data): Promise<void>;
  remove(path: string): Promise<void>;
  /** كتابة عدة مستندات دفعة واحدة: إما تنجح كلها أو لا شيء. */
  /** merge: يحافظ على الحقول غير المذكورة في المستند الموجود. */
  setMany(entries: [path: string, data: Data][], options?: { merge?: boolean }): Promise<void>;
}

/** providers: password أو google.com. googleEmail: بريد حساب Google إن سُجّل به، وإلا فارغ. */
export interface AuthUser { uid: string; email: string; name: string; photoURL: string; emailVerified: boolean; providers?: string[]; googleEmail?: string }
export interface Auth {
  watch(next: (user: AuthUser | null) => void): () => void;
  google(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  resetPassword(email: string): Promise<void>;
  verifyEmail(): Promise<void>;
  signOut(): Promise<void>;
  /** رمز دخول صاحب الجلسة، لخادم الإشعارات */
  token(): Promise<string>;
}

export interface Backend { demo: boolean; store: Store; auth: Auth }
