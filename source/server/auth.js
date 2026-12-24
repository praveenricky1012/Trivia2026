// Raxy-Gaming.PK: organiser accounts. One Durable Object (SQLite) holds the organiser's sessions, the login
// lockout table and the organiser's question history. Every query uses bound parameters.
import { DurableObject } from 'cloudflare:workers';
import { checkPassword, randomToken, sha256, sameText, SESSION_SECONDS, SESSION_MAX_SECONDS } from './security.js';
import { findDuplicate, quickId } from '../src/dedupe.js';
import { fingerprint } from './refresh.js';
import SEED from './seed-bank.js';

const ROUNDS = new Set(['weird', 'decode', 'factfiction', 'office', 'brain', 'rapid']);
const DIFFS = new Set(['easy', 'moderate', 'hard']);
const NIGHTLY_MAX = 40;   // new questions added each night
// A question as the game expects it, or null. Everything is length-limited and typed.
export function cleanQuestion(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return null;
  const s = (v, n) => (typeof v === 'string' && v.trim() && v.length <= n ? v.trim() : null);
  const question = s(q.question, 300), correct = s(q.correctAnswer, 120);
  const tf = q.format === 'tf';
  const options = Array.isArray(q.options) ? q.options.map((o) => s(o, 120)) : [];
  if (!question || !correct || options.length !== (tf ? 2 : 4) || options.some((o) => !o) || !options.includes(correct) || new Set(options).size !== options.length) return null;
  const roundType = ROUNDS.has(q.roundType) ? q.roundType : null; if (!roundType) return null;
  const out = { question, options, correctAnswer: correct, roundType, format: tf ? 'tf' : 'mc',
    difficulty: DIFFS.has(q.difficulty) ? q.difficulty : q.difficulty === 'medium' ? 'moderate' : 'moderate',
    region: q.region === 'india' ? 'india' : 'global', category: s(q.category, 60) || 'Trivia' };
  if (s(q.funFact, 400)) out.funFact = s(q.funFact, 400);
  if (s(q.emoji, 40)) out.emoji = s(q.emoji, 40);
  if (s(q.letters, 30)) out.letters = s(q.letters, 30);
  if (s(q.credit, 120)) out.credit = s(q.credit, 120);
  out.id = typeof q.id === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(q.id) ? q.id : quickId(out).replace(/^o_/, 'q_');
  return out;
}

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
    this.sql.exec(`CREATE TABLE IF NOT EXISTS questions (id TEXT PRIMARY KEY, q TEXT NOT NULL, added INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
  }

  // ---- the question bank lives here (Cloudflare storage), not in the website or the repository
  ensureBank() {
    const n = this.sql.exec('SELECT COUNT(*) AS n FROM questions').one().n;
    if (n || !SEED || !Array.isArray(SEED.questions)) return n;
    const now = Date.now(); let k = 0;
    for (const raw of SEED.questions) { const q = cleanQuestion(raw); if (q) { this.sql.exec('INSERT OR IGNORE INTO questions (id, q, added) VALUES (?, ?, ?)', q.id, JSON.stringify(q), now); k++; } }
    return k;
  }
  async bankCount() { return this.ensureBank(); }
  async bankQuestions() {
    this.ensureBank();
    return this.sql.exec('SELECT q FROM questions ORDER BY added, id').toArray().map((r) => { try { return JSON.parse(r.q); } catch { return null; } }).filter(Boolean);
  }
  // Organiser adds questions from a file: every one is checked, and duplicates or near-duplicates are skipped.
  // the nightly job: today's fresh questions from the public sites, minus anything the Daily Challenge has shown
  async refreshBank(list, demoIds = [], excludeFps = [], errors = []) {
    const skip = new Set(excludeFps);
    const ok = (Array.isArray(list) ? list : []).filter((q) => q && !skip.has(fingerprint(q.question, q.correctAnswer)));
    // a balanced handful each night (India-focused, global, fact-or-fiction in turn), so the bank stays a sensible size
    const groups = [ok.filter((q) => q.format !== 'tf' && q.region === 'india'), ok.filter((q) => q.format !== 'tf' && q.region !== 'india'), ok.filter((q) => q.format === 'tf')], keep = [];
    while (groups.some((g) => g.length)) for (const g of groups) if (g.length) keep.push(g.shift());
    const r = await this.importQuestions(keep, demoIds, NIGHTLY_MAX);
    const info = { at: Date.now(), added: r.added, offered: keep.length, total: r.total, errors: errors.slice(0, 5) };
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', 'refresh', JSON.stringify(info));
    return info;
  }
  async lastRefresh() { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'refresh').toArray()[0]; return r ? JSON.parse(r.v) : null; }
  async importQuestions(list, demoIds = [], max = 500) {
    this.ensureBank();
    const have = await this.bankQuestions(), demo = new Set(demoIds), added = [], skipped = []; let invalid = 0;
    for (const raw of (Array.isArray(list) ? list : []).slice(0, 500)) {
      if (added.length >= max) break;
      const q = cleanQuestion({ ...raw, id: undefined }); if (!q) { invalid++; continue; }
      const dup = findDuplicate(q, have.concat(added)); if (dup) { skipped.push({ question: q.question.slice(0, 120), why: dup.why }); continue; }
      if (demo.has(q.id) || this.sql.exec('SELECT 1 FROM questions WHERE id = ?', q.id).toArray().length) { skipped.push({ question: q.question.slice(0, 120), why: 'already in the bank' }); continue; }
      this.sql.exec('INSERT INTO questions (id, q, added) VALUES (?, ?, ?)', q.id, JSON.stringify(q), Date.now()); added.push(q);
    }
    return { ok: true, added: added.length, skipped, invalid, total: this.sql.exec('SELECT COUNT(*) AS n FROM questions').one().n };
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
