// Organiser login and room certificates.
// The organiser's private signing key ships locked (AES-GCM, key derived from the password with PBKDF2).
// Logging in = unlocking it. Every room's game script carries a certificate signed with it, and players'
// devices reject any room without a valid certificate, so only the organiser can create or host rooms.
/* global __ORG_KEY__ */
const ORG = typeof __ORG_KEY__ !== 'undefined' ? __ORG_KEY__ : null;
const subtle = () => (globalThis.crypto && crypto.subtle ? crypto.subtle : null);
const unb64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
let unlocked = null;   // { priv } after login, kept in memory only

export async function unlock(password) {
  if (!ORG || !subtle()) return false;
  try {
    const base = await subtle().importKey('raw', new TextEncoder().encode(String(password).trim()), 'PBKDF2', false, ['deriveKey']);
    const aes = await subtle().deriveKey({ name: 'PBKDF2', salt: unb64(ORG.salt), iterations: ORG.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(ORG.iv) }, aes, unb64(ORG.data));
    unlocked = { priv: JSON.parse(new TextDecoder().decode(plain)) };
    return true;
  } catch { return false; }   // wrong password: the lock does not open
}
export const isOrganiser = () => !!unlocked;
const certText = (room, hostPub, at) => `mct-room|${room}|${hostPub ? hostPub.x + '.' + hostPub.y : ''}|${at}`;
export async function makeCert(room, hostPub) {
  if (!unlocked) throw new Error('organiser login needed');
  const at = Date.now();
  const k = await subtle().importKey('jwk', unlocked.priv, ALG, false, ['sign']);
  return { at, sig: b64(await subtle().sign(SIG, k, new TextEncoder().encode(certText(room, hostPub, at)))) };
}
const ok = new Map();
export async function checkCert(script) {
  if (!ORG) return true;                       // build without an organiser key (tests)
  if (!subtle()) return false;
  const c = script && script.cert; if (!c || !c.sig) return false;
  const txt = certText(script.room, script.hostPub, c.at); if (ok.has(txt + c.sig)) return ok.get(txt + c.sig);
  try {
    const k = await subtle().importKey('jwk', { ...ORG.pub, ext: true }, ALG, false, ['verify']);
    const good = await subtle().verify(SIG, k, unb64(c.sig), new TextEncoder().encode(txt)); ok.set(txt + c.sig, good); return good;
  } catch { return false; }
}

// Signing small organiser-only data (the dashboard announcement board) with the same organiser key.
export async function signAsOrganiser(text) {
  if (!unlocked) throw new Error('organiser login needed');
  const k = await subtle().importKey('jwk', unlocked.priv, ALG, false, ['sign']);
  return b64(await subtle().sign(SIG, k, new TextEncoder().encode(text)));
}
export async function verifyOrganiser(text, sig) {
  if (!ORG) return true;                       // build without an organiser key (tests)
  if (!subtle() || !sig) return false;
  try { const k = await subtle().importKey('jwk', { ...ORG.pub, ext: true }, ALG, false, ['verify']); return await subtle().verify(SIG, k, unb64(sig), new TextEncoder().encode(text)); } catch { return false; }
}
