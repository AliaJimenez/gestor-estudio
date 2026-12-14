// Generates the VAPID key pair used to sign push notifications.
//   - public key  -> written into wrangler.jsonc (it is public; the browser needs it)
//   - private key -> .dev.vars (local `wrangler dev`) and .vapid-private.json, both git-ignored.
//     Upload it once with:  npx wrangler secret put VAPID_PRIVATE_JWK < .vapid-private.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

if (existsSync('.vapid-private.json') && !process.argv.includes('--force')) {
  console.log('Keys already exist (.vapid-private.json). Use --force to replace them.');
  process.exit(0);
}

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
const publicKey = Buffer.from(publicRaw).toString('base64url');

writeFileSync('.vapid-private.json', JSON.stringify(privateJwk));
writeFileSync('.dev.vars', `VAPID_PRIVATE_JWK='${JSON.stringify(privateJwk)}'\n`);
const config = readFileSync('wrangler.jsonc', 'utf8').replace(/"VAPID_PUBLIC_KEY": "[^"]*"/, `"VAPID_PUBLIC_KEY": "${publicKey}"`);
writeFileSync('wrangler.jsonc', config);
console.log('VAPID public key:', publicKey);
