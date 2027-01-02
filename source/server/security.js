// Raxy-Gaming.PK: security helpers shared by the Worker and its Durable Objects.

const enc = new TextEncoder();
export const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const randomToken = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(s)));

// Compares two strings in time that doesn't depend on where they differ.
export function sameText(a, b) {
  a = String(a); b = String(b); let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// Organiser password check against "pbkdf2-sha256$<rounds>$<salt>$<hash>" (made by scripts/hash-password.mjs).
// Cloudflare Workers allow at most 100,000 PBKDF2 rounds.
export const PBKDF2_ROUNDS = 100000;
export async function pbkdf2(password, salt, rounds = PBKDF2_ROUNDS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return b64u(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, 256));
}
export async function checkPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const rounds = Number(parts[1]); if (!Number.isInteger(rounds) || rounds < 10000 || rounds > PBKDF2_ROUNDS) return false;
  if (typeof password !== 'string' || !password || password.length > 256) return false;
  return sameText(await pbkdf2(password, unb64(parts[2]), rounds), parts[3]);
}

// Security headers for every response the Worker writes itself (static files get the same ones from _headers).
export const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: blob:", "media-src 'self' blob: data:", "connect-src 'self'", "worker-src 'self'",
  "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()',
  'cross-origin-opener-policy': 'same-origin',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
};
export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS, ...extra } });
}
export function withSecurity(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}

// Only this site may call the API or open game sockets. Browsers send Origin on every POST and WebSocket.
// Same-site reads (GET) may come without Origin; then the browser's Sec-Fetch-Site header must say same-origin.
export function originOk(req, env) {
  const origin = req.headers.get('origin');
  if (!origin) {
    if (req.method !== 'GET' || req.headers.get('upgrade')) return false;
    const site = req.headers.get('sec-fetch-site');
    return !site || site === 'same-origin' || site === 'none';
  }
  const self = new URL(req.url).origin;
  if (origin === self) return true;
  const extra = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return extra.includes(origin);
}

// Session cookie. "__Host-" makes browsers insist on Secure, Path=/ and no Domain.
export const COOKIE = '__Host-raxy_sid';
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${PBKDF2_ROUNDS}$${b64u(salt)}$${await pbkdf2(password, salt, PBKDF2_ROUNDS)}`;
}
export const SESSION_SECONDS = 2 * 3600, SESSION_MAX_SECONDS = 12 * 3600;
export function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
export function readCookie(req) {
  const raw = req.headers.get('cookie') || '';
  for (const part of raw.split(';')) { const [k, ...v] = part.trim().split('='); if (k === COOKIE) { const t = v.join('='); return /^[A-Za-z0-9_-]{40,64}$/.test(t) ? t : null; } }
  return null;
}
export const clientIp = (req) => req.headers.get('cf-connecting-ip') || 'local';
