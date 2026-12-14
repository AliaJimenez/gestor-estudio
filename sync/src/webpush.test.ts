import { describe, expect, it } from 'vitest';
import { b64urlDecode, b64urlEncode, ecdhParams, encryptPayload, vapidJwt, type PushSubscriptionJson } from './webpush';

/** What a browser does when it receives a push: RFC 8291 decryption with its own private key. */
async function decryptAsBrowser(body: Uint8Array<ArrayBuffer>, uaKeys: CryptoKeyPair, authSecret: Uint8Array<ArrayBuffer>) {
  const salt = body.slice(0, 16);
  const recordSize = new DataView(body.buffer).getUint32(16);
  const idLen = body[20];
  const asPublic = body.slice(21, 21 + idLen);
  const ciphertext = body.slice(21 + idLen);

  const uaPublic = new Uint8Array((await crypto.subtle.exportKey('raw', uaKeys.publicKey)) as ArrayBuffer);
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits(ecdhParams(asKey), uaKeys.privateKey, 256));
  const hkdf = async (salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) => {
    const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
  };
  const enc = (s: string) => new TextEncoder().encode(s);
  const join = (...p: Uint8Array[]) => {
    const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const x of p) {
      out.set(x, o);
      o += x.length;
    }
    return out;
  };
  const ikm = await hkdf(authSecret, ecdh, join(enc('WebPush: info'), new Uint8Array([0]), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, join(enc('Content-Encoding: aes128gcm'), new Uint8Array([0])), 16);
  const nonce = await hkdf(salt, ikm, join(enc('Content-Encoding: nonce'), new Uint8Array([0])), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ciphertext));
  expect(plain.at(-1)).toBe(2); // last-record delimiter
  return { recordSize, text: new TextDecoder().decode(plain.slice(0, -1)) };
}

describe('Web Push encryption (RFC 8291)', () => {
  it('produces a record that the subscribed browser can decrypt', async () => {
    const uaKeys = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const authSecret = crypto.getRandomValues(new Uint8Array(16));
    const subscription: PushSubscriptionJson = {
      endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
      keys: {
        p256dh: b64urlEncode(new Uint8Array((await crypto.subtle.exportKey('raw', uaKeys.publicKey)) as ArrayBuffer)),
        auth: b64urlEncode(authSecret),
      },
    };
    const message = JSON.stringify({ title: 'Fin del enfoque', body: 'Toca descanso.' });
    const body = await encryptPayload(new TextEncoder().encode(message), subscription);
    const result = await decryptAsBrowser(body, uaKeys, authSecret);
    expect(result).toEqual({ recordSize: 4096, text: message });
  });
});

describe('VAPID (RFC 8292)', () => {
  it('signs a JWT for the push service origin that verifies with the public key', async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const privateJwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
    const publicRaw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
    const jwt = await vapidJwt(
      'https://fcm.googleapis.com/fcm/send/abc',
      { privateJwk, publicKey: b64urlEncode(publicRaw), subject: 'https://example.com' },
      1_000_000,
    );
    const [h, c, s] = jwt.split('.');
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(h)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(b64urlDecode(c)))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: 1_000_000 + 12 * 3600,
      sub: 'https://example.com',
    });
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pair.publicKey,
      b64urlDecode(s),
      new TextEncoder().encode(`${h}.${c}`),
    );
    expect(ok).toBe(true);
  });
});
