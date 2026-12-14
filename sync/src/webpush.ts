/*
 * Web Push with WebCrypto only (runs on Cloudflare Workers, no Node APIs).
 *
 *   - Message encryption: RFC 8291 ("aes128gcm" content coding, RFC 8188).
 *   - Sender identification: VAPID, RFC 8292 (an ES256 JWT signed with our private key).
 *
 * The browser gives us a subscription: an endpoint URL plus two keys (p256dh, auth).
 * We encrypt the payload so only that browser can read it, sign a JWT so the push
 * service knows who we are, and POST it to the endpoint.
 */

export interface PushSubscriptionJson {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** VAPID key pair as a JWK private key (contains d, x, y) plus the raw public key in base64url. */
export interface VapidKeys {
  privateJwk: JsonWebKey;
  publicKey: string;
  /** Contact for the push service, e.g. "mailto:someone@example.com" or a URL. */
  subject: string;
}

// --- base64url helpers ---

export function b64urlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Uint8Array<ArrayBuffer> {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

const text = (s: string) => new TextEncoder().encode(s);

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8);
  return new Uint8Array(bits);
}

/** ECDH derive parameters with the standard "public" field name. */
export function ecdhParams(publicKey: CryptoKey): SubtleCryptoDeriveKeyAlgorithm {
  return { name: 'ECDH', public: publicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
}

// --- RFC 8291 encryption ---

export interface EncryptOptions {
  /** For tests only: fixed salt and sender key pair. */
  salt?: Uint8Array<ArrayBuffer>;
  senderKeys?: CryptoKeyPair;
}

/** Encrypts `payload` for one subscription. Returns the request body (aes128gcm record). */
export async function encryptPayload(
  payload: Uint8Array,
  subscription: PushSubscriptionJson,
  options: EncryptOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = b64urlDecode(subscription.keys.p256dh);
  const authSecret = b64urlDecode(subscription.keys.auth);

  const senderKeys =
    options.senderKeys ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', senderKeys.publicKey)) as ArrayBuffer);

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(
    // Standard WebCrypto parameter name is "public" (workers-types spells it "$public").
    await crypto.subtle.deriveBits(ecdhParams(uaKey), senderKeys.privateKey, 256),
  );

  // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" || 0x00 || ua_public || as_public, 32)
  const keyInfo = concat(text('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);

  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, concat(text('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16);
  const nonce = await hkdf(salt, ikm, concat(text('Content-Encoding: nonce'), new Uint8Array([0])), 12);

  // Single record: payload followed by the 0x02 "last record" delimiter.
  const plaintext = concat(payload, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext));

  // Header: salt(16) | record size(4, big endian) | key id length(1) | key id (sender public key)
  const header = new Uint8Array(16 + 4 + 1);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
}

// --- RFC 8292 VAPID ---

/** Signed JWT that identifies us to the push service of `endpoint`. */
export async function vapidJwt(endpoint: string, vapid: VapidKeys, nowSeconds = Math.floor(Date.now() / 1000)) {
  const audience = new URL(endpoint).origin;
  const header = b64urlEncode(text(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(text(JSON.stringify({ aud: audience, exp: nowSeconds + 12 * 3600, sub: vapid.subject })));
  const unsigned = `${header}.${claims}`;
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto returns the raw r||s signature, which is exactly the JOSE format.
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(unsigned)));
  return `${unsigned}.${b64urlEncode(signature)}`;
}

export interface PushResult {
  status: number;
  /** The subscription no longer exists and should be forgotten. */
  gone: boolean;
}

/** Sends one notification. `ttlSeconds` is how long the push service may keep it if the device is offline. */
export async function sendPush(
  subscription: PushSubscriptionJson,
  data: unknown,
  vapid: VapidKeys,
  ttlSeconds = 120,
): Promise<PushResult> {
  const body = await encryptPayload(text(JSON.stringify(data)), subscription);
  const jwt = await vapidJwt(subscription.endpoint, vapid);
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body,
  });
  return { status: response.status, gone: response.status === 404 || response.status === 410 };
}
