/** التحقق من رمز دخول Firebase، وقراءة Firestore بصلاحيات صاحبه: القواعد نفسها تحكم ما يراه الخادم. */
import { unb64u } from './crypto';

const JWKS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cache: { keys: (JsonWebKey & { kid: string })[]; until: number } | null = null;

async function publicKey(kid: string) {
  let found = cache && cache.until > Date.now() ? cache.keys.find((k) => k.kid === kid) : undefined;
  if (!found) {
    const response = await fetch(JWKS);
    if (!response.ok) throw new Error('jwks');
    const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 3600);
    cache = { keys: ((await response.json()) as { keys: (JsonWebKey & { kid: string })[] }).keys, until: Date.now() + maxAge * 1000 };
    found = cache.keys.find((k) => k.kid === kid);
  }
  return found;
}

/** معرف صاحب الرمز، أو null إن لم يكن رمزاً صالحاً من هذا المشروع. */
export async function verifyToken(token: string, project: string, now = Date.now()): Promise<string | null> {
  try {
    const [head, body, signature] = token.split('.');
    const read = (part: string) => JSON.parse(new TextDecoder().decode(unb64u(part)));
    const header = read(head), claims = read(body);
    const seconds = now / 1000;
    if (header.alg !== 'RS256' || claims.aud !== project || claims.iss !== `https://securetoken.google.com/${project}`) return null;
    if (!(claims.exp > seconds) || !(claims.iat <= seconds + 300) || typeof claims.sub !== 'string' || !claims.sub) return null;
    const jwk = await publicKey(header.kid);
    if (!jwk) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    const ok = await crypto.subtle.verify(algorithm, key, unb64u(signature), new TextEncoder().encode(`${head}.${body}`));
    return ok ? claims.sub : null;
  } catch { return null; }
}

type Value = Record<string, unknown>;
function decode(v: Value): unknown {
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue as string);
  if ('arrayValue' in v) return ((v.arrayValue as { values?: Value[] }).values ?? []).map(decode);
  if ('mapValue' in v) return fields((v.mapValue as { fields?: Record<string, Value> }).fields);
  return null;
}
const fields = (f: Record<string, Value> = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));

export type Doc = Record<string, unknown> & { updatedTime: number };

export function firestore(project: string, token: string) {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents/v2/main`;
  const request = (path: string, query = '') =>
    fetch(`${base}/${path.split('/').map(encodeURIComponent).join('/')}${query}`, { headers: { authorization: `Bearer ${token}` } });
  return {
    /** null إن لم يوجد المستند أو منعت القواعد قراءته. */
    async get(path: string): Promise<Doc | null> {
      const response = await request(path);
      if (!response.ok) return null;
      const json = (await response.json()) as { fields?: Record<string, Value>; updateTime?: string };
      return { ...fields(json.fields), updatedTime: Date.parse(json.updateTime ?? '') || 0 };
    },
    /** هل تسمح القواعد لصاحب الرمز بسرد هذه المجموعة؟ */
    canList: async (collection: string) => (await request(collection, '?pageSize=1')).ok,
  };
}
export type Firestore = ReturnType<typeof firestore>;
