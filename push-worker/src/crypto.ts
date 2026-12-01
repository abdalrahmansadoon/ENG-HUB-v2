/** تشفير Web Push (RFC 8291 وRFC 8188) وتوقيع VAPID (RFC 8292) بـ WebCrypto وحده. */

type Bytes = Uint8Array<ArrayBuffer>;
const text = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));

export const b64u = (bytes: ArrayBuffer | Uint8Array) => {
  let s = '';
  for (const b of new Uint8Array(bytes as ArrayBuffer)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const unb64u = (s: string): Bytes => {
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};
const join = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

async function hkdf(ikm: ArrayBuffer | Uint8Array, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm as Bytes, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

const curve = { name: 'ECDH', namedCurve: 'P-256' } as const;

/** جسم طلب الدفع المشفر لجهاز واحد. */
export async function encrypt(payload: string, p256dh: string, auth: string): Promise<Bytes> {
  const device = unb64u(p256dh);
  const deviceKey = await crypto.subtle.importKey('raw', device, curve, false, []);
  const local = await crypto.subtle.generateKey(curve, true, ['deriveBits']) as CryptoKeyPair;
  const localPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey) as ArrayBuffer);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey } as EcdhKeyDeriveParams, local.privateKey, 256);
  const ikm = await hkdf(shared, unb64u(auth), join(text('WebPush: info\0'), device, localPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await hkdf(ikm, salt, text('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(ikm, salt, text('Content-Encoding: nonce\0'), 12);
  // سجل واحد: 2 تعني آخر سجل.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text(payload), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, localPublic.length]), localPublic, sealed);
}

export async function newVapidKeys(): Promise<{ jwk: JsonWebKey; publicKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  return {
    jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey,
    publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer),
  };
}

export async function vapidHeader(endpoint: string, subject: string, keys: { jwk: JsonWebKey; publicKey: string }, now = Date.now()) {
  const part = (value: unknown) => b64u(text(JSON.stringify(value)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(body));
  return `vapid t=${body}.${b64u(signature)}, k=${keys.publicKey}`;
}
