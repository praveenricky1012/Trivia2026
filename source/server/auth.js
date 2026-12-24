// Raxy-Gaming.PK: organiser accounts. One Durable Object (SQLite) holds the organiser's sessions, the login
// lockout table and the organiser's question history. Every query uses bound parameters.
import { DurableObject } from 'cloudflare:workers';
import { checkPassword, randomToken, sha256, sameText, SESSION_SECONDS, SESSION_MAX_SECONDS } from './security.js';

const LOCK_TRIES = 8, LOCK_MS = 15 * 60000;

export class Auth extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, csrf TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, pv TEXT NOT NULL DEFAULT '')`);
    try { this.sql.exec(`ALTER TABLE sessions ADD COLUMN pv TEXT NOT NULL DEFAULT ''`); } catch { /* already there */ }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL, until INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS played (id TEXT PRIMARY KEY)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS retired (id TEXT PRIMARY KEY)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS online (id TEXT PRIMARY KEY, q TEXT NOT NULL)`);
  }

  // which password a session was made with: changing the password ends every session at once
  async pv() { return (await sha256('pv:' + (this.env.ORGANISER_PASSWORD_HASH || ''))).slice(0, 16); }

  // ---- login, sessions, logout
  async login(ip, password) {
    const now = Date.now(); ip = String(ip).slice(0, 64);
    if (!this.env.ORGANISER_PASSWORD_HASH) return { ok: false, status: 503, error: 'The organiser password has not been set on the server yet.' };
    const f = this.sql.exec('SELECT n, first, until FROM fails WHERE ip = ?', ip).toArray()[0];
    if (f && f.until > now) return { ok: false, status: 429, error: 'Too many wrong tries. Wait 15 minutes and try again.', retryAfter: Math.ceil((f.until - now) / 1000) };
    const good = await checkPassword(password, this.env.ORGANISER_PASSWORD_HASH);
    if (!good) {
      let n = f && now - f.first < LOCK_MS ? f.n + 1 : 1, first = f && now - f.first < LOCK_MS ? f.first : now, until = 0;
      if (n >= LOCK_TRIES) { until = now + LOCK_MS; n = 0; first = now; }
      this.sql.exec('INSERT INTO fails (ip, n, first, until) VALUES (?, ?, ?, ?) ON CONFLICT(ip) DO UPDATE SET n = excluded.n, first = excluded.first, until = excluded.until', ip, n, first, until);
      this.sql.exec('DELETE FROM fails WHERE until < ? AND first < ?', now, now - LOCK_MS);
      return until ? { ok: false, status: 429, error: 'Too many wrong tries. Wait 15 minutes and try again.', retryAfter: LOCK_MS / 1000 } : { ok: false, status: 401, error: 'Wrong organiser password.' };
    }
    this.sql.exec('DELETE FROM fails WHERE ip = ?', ip);
    this.sql.exec('DELETE FROM sessions WHERE expires < ? OR created < ?', now, now - SESSION_MAX_SECONDS * 1000);
    const token = randomToken(32), csrf = randomToken(24);
    this.sql.exec('INSERT INTO sessions (id, csrf, created, expires, pv) VALUES (?, ?, ?, ?, ?)', await sha256(token), csrf, now, now + SESSION_SECONDS * 1000, await this.pv());
    return { ok: true, token, csrf, expiresIn: SESSION_SECONDS };
  }
  // Is this cookie a live organiser session? Sliding expiry: use keeps it alive, up to 12 hours in total.
  async check(token, csrf) {
    if (!token) return { ok: false };
    const now = Date.now(), id = await sha256(token);
    const s = this.sql.exec('SELECT csrf, created, expires, pv FROM sessions WHERE id = ?', id).toArray()[0];
    if (!s || s.expires < now || now - s.created > SESSION_MAX_SECONDS * 1000 || s.pv !== (await this.pv())) { if (s) this.sql.exec('DELETE FROM sessions WHERE id = ?', id); return { ok: false }; }
    if (csrf !== undefined && !sameText(csrf, s.csrf)) return { ok: false, csrfBad: true };
    let renewed = false;
    if (s.expires - now < (SESSION_SECONDS * 1000) / 2) {
      const exp = Math.min(now + SESSION_SECONDS * 1000, s.created + SESSION_MAX_SECONDS * 1000);
      this.sql.exec('UPDATE sessions SET expires = ? WHERE id = ?', exp, id); renewed = true;
    }
    return { ok: true, csrf: s.csrf, renewed, expiresIn: Math.round((Math.min(now + SESSION_SECONDS * 1000, s.created + SESSION_MAX_SECONDS * 1000) - now) / 1000) };
  }
  async logout(token) { if (token) this.sql.exec('DELETE FROM sessions WHERE id = ?', await sha256(token)); return { ok: true }; }
  async logoutAll() { this.sql.exec('DELETE FROM sessions'); return { ok: true }; }

  // ---- the organiser's question history (played, deleted for good, fetched online)
  async bankGet() {
    return {
      played: this.sql.exec('SELECT id FROM played').toArray().map((r) => r.id),
      retired: this.sql.exec('SELECT id FROM retired').toArray().map((r) => r.id),
      online: this.sql.exec('SELECT q FROM online').toArray().map((r) => { try { return JSON.parse(r.q); } catch { return null; } }).filter(Boolean),
    };
  }
  async bankOp(b) {
    const okId = (x) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(x);
    const ids = Array.isArray(b && b.ids) ? b.ids.filter(okId).slice(0, 5000) : [];
    if (b.op === 'played') { for (const id of ids) this.sql.exec('INSERT OR IGNORE INTO played (id) VALUES (?)', id); return { ok: true }; }
    if (b.op === 'unplayed') { for (const id of ids) this.sql.exec('DELETE FROM played WHERE id = ?', id); return { ok: true }; }
    if (b.op === 'retire') {
      for (const id of ids) { this.sql.exec('INSERT OR IGNORE INTO retired (id) VALUES (?)', id); this.sql.exec('DELETE FROM played WHERE id = ?', id); this.sql.exec('DELETE FROM online WHERE id = ?', id); }
      return { ok: true, retired: this.sql.exec('SELECT COUNT(*) AS n FROM retired').one().n };
    }
    if (b.op === 'online') {
      let n = 0;
      for (const q of (Array.isArray(b.questions) ? b.questions : []).slice(0, 200)) {
        if (!q || !okId(q.id) || typeof q.question !== 'string' || !Array.isArray(q.options)) continue;
        const s = JSON.stringify(q); if (s.length > 4000) continue;
        if (this.sql.exec('SELECT 1 FROM retired WHERE id = ?', q.id).toArray().length) continue;
        this.sql.exec('INSERT OR REPLACE INTO online (id, q) VALUES (?, ?)', q.id, s); n++;
      }
      return { ok: true, added: n };
    }
    return { ok: false, error: 'unknown op' };
  }
}
