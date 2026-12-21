// Creates the organiser key file: a signing key pair whose private half is locked with the organiser password.
// Only someone who knows the password can unlock it, and every room must carry a certificate signed with it,
// so nobody can create or host a room without logging in as the organiser.
// Usage: node scripts/organiser-key.mjs NEWPASSWORD [out-file]   (then rebuild)
import { webcrypto as c } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const pw = process.argv[2];
if (!pw) { console.error('Usage: node scripts/organiser-key.mjs NEWPASSWORD [out-file]'); process.exit(1); }
const out = process.argv[3] || 'organiser_key.json';
const ITER = 600000;
const kp = await c.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = await c.subtle.exportKey('jwk', kp.publicKey), priv = await c.subtle.exportKey('jwk', kp.privateKey);
const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
const base = await c.subtle.importKey('raw', new TextEncoder().encode(pw.trim()), 'PBKDF2', false, ['deriveKey']);
const aes = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const data = new Uint8Array(await c.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(priv))));
const b64 = (u) => Buffer.from(u).toString('base64');
writeFileSync(out, JSON.stringify({ v: 1, pub: { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, salt: b64(salt), iv: b64(iv), iter: ITER, data: b64(data) }, null, 1) + '\n');
console.log('Organiser key written to', out, '— rebuild the site, and set the same password on the game server if you use one.');
