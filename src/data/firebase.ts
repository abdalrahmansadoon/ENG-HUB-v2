import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, type User,
} from 'firebase/auth';
import {
  collection, deleteDoc, doc, getDocs, initializeFirestore, limit, onSnapshot, orderBy, persistentLocalCache,
  persistentMultipleTabManager, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
  type DocumentData, type QueryConstraint,
} from 'firebase/firestore';
import type { FirebaseConfig } from '../lib/config';
import { NOW, type QueryOptions, type Auth, type AuthUser, type Backend, type Data, type Store } from './store';

const encode = (data: Data) =>
  Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === NOW ? serverTimestamp() : v]));
const decode = (id: string, data: DocumentData) => ({
  ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v instanceof Timestamp ? v.toMillis() : v])),
  id,
});

/**
 * بيانات هذه النسخة تحت v2/main حتى لا تختلط بمجموعات النسخة القديمة في المشروع نفسه.
 * مجموعة admins وحدها مشتركة بينهما.
 */
export const resolvePath = (path: string) => (path.startsWith('admins/') ? path : `v2/main/${path}`);

function constraintsOf(q: QueryOptions) {
  const constraints: QueryConstraint[] = [];
  if (q.where) {
    const [field, op, value] = q.where;
    constraints.push(where(field, op, field === 'createdAt' && typeof value === 'number' ? Timestamp.fromMillis(value) : value));
  }
  if (q.orderBy) constraints.push(orderBy(...q.orderBy));
  if (q.limit) constraints.push(limit(q.limit));
  return constraints;
}

/** كم ننتظر رد الخادم على كتابة قبل أن نعدّها محفوظة على الجهاز. */
const PATIENCE = 8000;
/**
 * Firestore يحفظ الكتابة في الجهاز فوراً ولا يرد الخادم إلا عند الاتصال، فيبقى النموذج معلقاً دون إنترنت.
 * دون اتصال أو بعد مهلة نعدّ الكتابة تمت (وتُرسل لاحقاً)، وإن رفضها الخادم بعدها يُبلَّغ العضو.
 * استثناء: محاولات الاختبار تنتظر الخادم دائماً لأن نتيجتها لا تُترك للمحاولة لاحقاً.
 */
function early<T>(write: Promise<T>, path: string, value: T): Promise<T> {
  if (/\/attempts\//.test(path)) return write;
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const finish = () => { settled = true; resolve(value); };
    write.then((v) => { settled = true; resolve(v); }, (error) => {
      if (!settled) { settled = true; reject(error); return; }
      dispatchEvent(new CustomEvent('enghub:write-rejected', { detail: error }));
    });
    if (typeof navigator !== 'undefined' && !navigator.onLine) finish();
    else setTimeout(() => { if (!settled) finish(); }, PATIENCE);
  });
}

export function createFirebaseBackend(config: FirebaseConfig): Backend {
  const app = initializeApp(config);
  const fbAuth = getAuth(app);
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const options = { serverTimestamps: 'estimate' } as const;

  const store: Store = {
    watch(path, q, next, error) {
      return onSnapshot(query(collection(db, resolvePath(path)), ...constraintsOf(q)), { includeMetadataChanges: q.pending === true },
        (snap) => next(snap.docs.map((d) => ({ ...decode(d.id, d.data(options)), ...(q.pending && d.metadata.hasPendingWrites ? { pending: true } : {}) }))), error);
    },
    watchDoc: (path, next, error) =>
      onSnapshot(doc(db, resolvePath(path)), { includeMetadataChanges: true }, (d) => {
        // "غير موجود" من الذاكرة المحلية ليس تأكيداً: ننتظر رد الخادم.
        if (!d.exists() && d.metadata.fromCache) {
          // دون اتصال لن يصل رد: نعلن أنه غير محفوظ على الجهاز بدل تحميل لا ينتهي، ويصحح الرد القادم هذا.
          if (!navigator.onLine) error?.(Object.assign(new Error('offline'), { code: 'unavailable' }));
          return;
        }
        next(d.exists() ? decode(d.id, d.data(options)) : null);
      }, error),
    list: async (path, q = {}) => (await getDocs(query(collection(db, resolvePath(path)), ...constraintsOf(q)))).docs.map((d) => decode(d.id, d.data(options))),
    newId: () => doc(collection(db, '_')).id,
    async add(path, data) {
      // المعرف يُولَّد هنا فلا ننتظر الخادم لنعرفه.
      const ref = doc(collection(db, resolvePath(path)));
      await early(setDoc(ref, encode(data)), path, undefined);
      return ref.id;
    },
    set: (path, data) => early(setDoc(doc(db, resolvePath(path)), encode(data)), path, undefined),
    update: (path, data) => early(updateDoc(doc(db, resolvePath(path)), encode(data)), path, undefined),
    remove: (path) => early(deleteDoc(doc(db, resolvePath(path))), path, undefined),
    async setMany(entries, options) {
      const batch = writeBatch(db);
      for (const [path, data] of entries) batch.set(doc(db, resolvePath(path)), encode(data), { merge: options?.merge ?? false });
      await early(batch.commit(), entries.map(([x]) => x).join(','), undefined);
    },
  };

  let pendingName = '';
  const toUser = (u: User): AuthUser => ({
    uid: u.uid, email: u.email ?? '', photoURL: u.photoURL ?? '', emailVerified: u.emailVerified,
    providers: u.providerData.map((p) => p.providerId).filter((p) => p === 'password' || p === 'google.com'),
    googleEmail: u.providerData.find((p) => p.providerId === 'google.com')?.email ?? '',
    name: u.displayName || pendingName || u.email?.split('@')[0] || 'طالب',
  });
  const auth: Auth = {
    watch: (next) => onAuthStateChanged(fbAuth, (u) => next(u ? toUser(u) : null)),
    google: async () => { await signInWithPopup(fbAuth, new GoogleAuthProvider()); },
    signIn: async (email, password) => { await signInWithEmailAndPassword(fbAuth, email, password); },
    async signUp(name, email, password) {
      pendingName = name;
      const { user } = await createUserWithEmailAndPassword(fbAuth, email, password);
      await updateProfile(user, { displayName: name });
      await sendEmailVerification(user).catch(() => {});
    },
    resetPassword: (email) => sendPasswordResetEmail(fbAuth, email),
    verifyEmail: async () => { if (fbAuth.currentUser) await sendEmailVerification(fbAuth.currentUser); },
    signOut: () => signOut(fbAuth),
    token: async () => (await fbAuth.currentUser?.getIdToken()) ?? '',
  };
  return { demo: false, store, auth };
}
