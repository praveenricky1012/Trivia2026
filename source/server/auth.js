// Raxy-Gaming.PK: organiser accounts. One Durable Object (SQLite) holds the organiser's sessions, the login
// lockout table, the organiser's question history, the account log and the site switches. Every query uses bound
// parameters.
//  • Passwords are kept only as one-way PBKDF2 hashes: the deploy password (Worker secret, from GitHub), a password
//    changed from the dashboard (which then replaces it), and an optional backup password. None can be read back.
//  • Either password signs in (same lockout); a backup sign-in can set a new organiser password. Changing the
//    password ends every other session. If the GitHub password is changed and redeployed, it takes over again
//    (the way back in if both passwords are forgotten).
//  • The account log: each sign-in (which password, when, how long, device), the actions in it, password and backup
//    changes, wrong tries (networks stored only as a hash).
//  • Site switches: maintenance mode and games paused for players (the organiser always keeps full access).
import { DurableObject } from 'cloudflare:workers';
import { checkPassword, hashPassword, randomToken, sha256, sameText, SESSION_SECONDS, SESSION_MAX_SECONDS } from './security.js';
import { checkNewPassword, cleanLine, hintWarning, usageByDay, cleanSettings, describeSettings, PASSWORD_MIN, BACKUP_MIN, HINT_MAX } from './account.js';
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

const LOCK_TRIES = 8, LOCK_MS = 15 * 60000, KEEP_VISITS = 500, KEEP_EVENTS = 2000;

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
    try { this.sql.exec(`ALTER TABLE sessions ADD COLUMN method TEXT NOT NULL DEFAULT 'password'`); } catch { /* already there */ }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS visits (n INTEGER PRIMARY KEY AUTOINCREMENT, sid TEXT UNIQUE NOT NULL, started INTEGER NOT NULL, last INTEGER NOT NULL, ended INTEGER, method TEXT NOT NULL, iph TEXT NOT NULL, ua TEXT NOT NULL, acts INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS events (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, visit INTEGER, kind TEXT NOT NULL, detail TEXT NOT NULL)`);
  }
  getMeta(k) { const r = this.sql.exec('SELECT v FROM meta WHERE k = ?', k).toArray()[0]; if (!r) return null; try { return JSON.parse(r.v); } catch { return null; } }
  putMeta(k, v) { if (v == null) this.sql.exec('DELETE FROM meta WHERE k = ?', k); else this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }
  event(kind, detail = '', visit = null) {
    this.sql.exec('INSERT INTO events (at, visit, kind, detail) VALUES (?, ?, ?, ?)', Date.now(), visit, kind, cleanLine(detail, 200));
    this.sql.exec('DELETE FROM events WHERE n <= (SELECT MAX(n) FROM events) - ?', KEEP_EVENTS);
  }
  visitOf(sid) { return this.sql.exec('SELECT n, method FROM visits WHERE sid = ?', sid).toArray()[0] || null; }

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

  // the organiser password in force: one changed from the dashboard, unless the deploy password (GitHub) has changed
  // since then, which takes over again (and is the way back in if both passwords are forgotten)
  mainHash() {
    const env = this.env.ORGANISER_PASSWORD_HASH || '', o = this.getMeta('pw');
    if (o && o.env !== env) { this.putMeta('pw', null); this.event('password', 'The password from the deploy settings (GitHub) took over'); return env; }
    return o ? o.hash : env;
  }
  // which password a session was made with: changing the password ends every session at once
  async pv() { return (await sha256('pv:' + this.mainHash())).slice(0, 16); }
  failed(ip, now, f) {   // one more wrong try from this network; 8 in 15 minutes locks it out for 15 minutes
    let n = f && now - f.first < LOCK_MS ? f.n + 1 : 1, first = f && now - f.first < LOCK_MS ? f.first : now, until = 0;
    if (n >= LOCK_TRIES) { until = now + LOCK_MS; n = 0; first = now; }
    this.sql.exec('INSERT INTO fails (ip, n, first, until) VALUES (?, ?, ?, ?) ON CONFLICT(ip) DO UPDATE SET n = excluded.n, first = excluded.first, until = excluded.until', ip, n, first, until);
    this.sql.exec('DELETE FROM fails WHERE until < ? AND first < ?', now, now - LOCK_MS);
    return until;
  }
  async newSession(method, ip, ua) {
    const now = Date.now(), token = randomToken(32), csrf = randomToken(24), sid = await sha256(token);
    this.sql.exec('DELETE FROM sessions WHERE expires < ? OR created < ?', now, now - SESSION_MAX_SECONDS * 1000);
    this.sql.exec('INSERT INTO sessions (id, csrf, created, expires, pv, method) VALUES (?, ?, ?, ?, ?, ?)', sid, csrf, now, now + SESSION_SECONDS * 1000, await this.pv(), method);
    this.sql.exec('INSERT INTO visits (sid, started, last, method, iph, ua) VALUES (?, ?, ?, ?, ?, ?)', sid, now, now, method, (await sha256('visit:' + ip)).slice(0, 12), cleanLine(ua, 120));
    this.sql.exec('DELETE FROM visits WHERE n <= (SELECT MAX(n) FROM visits) - ?', KEEP_VISITS);
    return { token, csrf, sid, visit: this.visitOf(sid).n };
  }

  // ---- login, sessions, logout
  async login(ip, password, ua = '') {
    const now = Date.now(); ip = String(ip).slice(0, 64);
    const main = this.mainHash();
    if (!main) return { ok: false, status: 503, error: 'The organiser password has not been set on the server yet.' };
    const f = this.sql.exec('SELECT n, first, until FROM fails WHERE ip = ?', ip).toArray()[0];
    if (f && f.until > now) return { ok: false, status: 429, error: 'Too many wrong tries. Wait 15 minutes and try again.', retryAfter: Math.ceil((f.until - now) / 1000) };
    const backup = this.getMeta('backup');
    const method = (await checkPassword(password, main)) ? 'password' : backup && (await checkPassword(password, backup.hash)) ? 'backup' : null;
    if (!method) {
      const until = this.failed(ip, now, f);
      this.event('fail', 'Wrong password' + (until ? '; that network is locked out for 15 minutes' : '') + ' · network ' + (await sha256('visit:' + ip)).slice(0, 6));
      return until ? { ok: false, status: 429, error: 'Too many wrong tries. Wait 15 minutes and try again.', retryAfter: LOCK_MS / 1000 } : { ok: false, status: 401, error: 'Wrong organiser password.' };
    }
    this.sql.exec('DELETE FROM fails WHERE ip = ?', ip);
    const s = await this.newSession(method, ip, ua);
    this.event('login', method === 'backup' ? 'Signed in with the backup password' : 'Signed in with the organiser password', s.visit);
    return { ok: true, token: s.token, csrf: s.csrf, expiresIn: SESSION_SECONDS, method };
  }
  // Is this cookie a live organiser session? Sliding expiry: use keeps it alive, up to 12 hours in total.
  async check(token, csrf) {
    if (!token) return { ok: false };
    const now = Date.now(), id = await sha256(token);
    const s = this.sql.exec('SELECT csrf, created, expires, pv, method FROM sessions WHERE id = ?', id).toArray()[0];
    if (!s || s.expires < now || now - s.created > SESSION_MAX_SECONDS * 1000 || s.pv !== (await this.pv())) { if (s) this.sql.exec('DELETE FROM sessions WHERE id = ?', id); return { ok: false }; }
    if (csrf !== undefined && !sameText(csrf, s.csrf)) return { ok: false, csrfBad: true };
    let renewed = false;
    if (s.expires - now < (SESSION_SECONDS * 1000) / 2) {
      const exp = Math.min(now + SESSION_SECONDS * 1000, s.created + SESSION_MAX_SECONDS * 1000);
      this.sql.exec('UPDATE sessions SET expires = ? WHERE id = ?', exp, id); renewed = true;
    }
    this.sql.exec('UPDATE visits SET last = ? WHERE sid = ? AND last < ?', now, id, now - 20000);   // time spent: the last sign of life
    return { ok: true, csrf: s.csrf, renewed, method: s.method, expiresIn: Math.round((Math.min(now + SESSION_SECONDS * 1000, s.created + SESSION_MAX_SECONDS * 1000) - now) / 1000) };
  }
  async logout(token) {
    if (!token) return { ok: true };
    const sid = await sha256(token), v = this.visitOf(sid);
    this.sql.exec('DELETE FROM sessions WHERE id = ?', sid);
    if (v) { this.sql.exec('UPDATE visits SET ended = ?, last = ? WHERE n = ? AND ended IS NULL', Date.now(), Date.now(), v.n); this.event('logout', 'Logged out', v.n); }
    return { ok: true };
  }
  // an organiser action, for the account log (the Worker calls this after its session check)
  async note(token, kind, detail, once = false) {   // once: skip it if this session already logged the same thing (reconnects)
    if (!token) return;
    const v = this.visitOf(await sha256(token)); if (!v) return;
    if (once && this.sql.exec('SELECT 1 FROM events WHERE visit = ? AND kind = ? AND detail = ?', v.n, kind, cleanLine(detail, 200)).toArray().length) return;
    this.sql.exec('UPDATE visits SET acts = acts + 1, last = ? WHERE n = ?', Date.now(), v.n);
    this.event(kind, detail, v.n);
  }

  // ---- passwords: change, backup, hint (each needs the password this session signed in with)
  async reauth(token, ip, current) {
    const now = Date.now(), sid = await sha256(token || ''), s = this.sql.exec('SELECT method FROM sessions WHERE id = ?', sid).toArray()[0];
    if (!s) return { error: 'Organiser login needed.', status: 401 };
    const f = this.sql.exec('SELECT n, first, until FROM fails WHERE ip = ?', ip).toArray()[0];
    if (f && f.until > now) return { error: 'Too many wrong tries. Wait 15 minutes and try again.', status: 429 };
    const backup = this.getMeta('backup');
    const hash = s.method === 'backup' ? backup && backup.hash : this.mainHash();
    if (!hash || !(await checkPassword(String(current || ''), hash))) { this.failed(ip, now, f); return { error: s.method === 'backup' ? "That isn't your backup password." : "That isn't your current organiser password.", status: 403 }; }
    return { method: s.method, sid, visit: (this.visitOf(sid) || {}).n || null };
  }
  async changePassword(token, ip, current, next, ua) {
    const a = await this.reauth(token, ip, current); if (a.error) return { ok: false, status: a.status, error: a.error };
    const c = checkNewPassword(next, PASSWORD_MIN); if (c.error) return { ok: false, status: 400, error: c.error };
    const backup = this.getMeta('backup');
    if (backup && (await checkPassword(next, backup.hash))) return { ok: false, status: 400, error: 'Use a password that is different from the backup password.' };
    this.putMeta('pw', { hash: await hashPassword(next), at: Date.now(), env: this.env.ORGANISER_PASSWORD_HASH || '' });
    this.event('password', a.method === 'backup' ? 'Organiser password reset using the backup password' : 'Organiser password changed', a.visit);
    if (a.visit) this.sql.exec('UPDATE visits SET ended = ?, last = ? WHERE n = ? AND ended IS NULL', Date.now(), Date.now(), a.visit);
    const s = await this.newSession('password', ip, ua);   // every other session has ended (the password changed); this device carries on
    this.event('login', 'Signed in with the new organiser password', s.visit);
    return { ok: true, token: s.token, csrf: s.csrf, expiresIn: SESSION_SECONDS, method: 'password' };
  }
  async setBackup(token, ip, current, next, hint, remove) {
    const a = await this.reauth(token, ip, current); if (a.error) return { ok: false, status: a.status, error: a.error };
    const had = this.getMeta('backup');
    if (remove) {
      if (a.method === 'backup') return { ok: false, status: 400, error: 'Sign in with the organiser password to remove the backup password.' };
      this.putMeta('backup', null); this.putMeta('hint', null); this.event('backup', 'Backup password removed', a.visit); return { ok: true };
    }
    const h = cleanLine(hint, HINT_MAX);
    if (typeof next === 'string' && next.length) {
      const c = checkNewPassword(next, BACKUP_MIN); if (c.error) return { ok: false, status: 400, error: c.error };
      if (await checkPassword(next, this.mainHash())) return { ok: false, status: 400, error: 'Use a backup password that is different from the organiser password.' };
      this.putMeta('backup', { hash: await hashPassword(next), at: Date.now() });
      this.putMeta('hint', h ? { text: h, at: Date.now() } : null);
      this.event('backup', (had ? 'Backup password changed' : 'Backup password set') + (h ? ', with a hint' : ''), a.visit);
      return { ok: true, warning: h ? hintWarning(h, next) : hintWarning('', next) };
    }
    if (!had) return { ok: false, status: 400, error: 'Set a backup password first.' };
    this.putMeta('hint', h ? { text: h, at: Date.now() } : null);
    this.event('backup', h ? 'Backup hint changed' : 'Backup hint removed', a.visit);
    return { ok: true, warning: '' };
  }
  async hint() { const b = this.getMeta('backup'), h = this.getMeta('hint'); return { backup: !!b, hint: b && h ? h.text : null }; }

  // ---- the account page: passwords' dates, sign-ins, time spent, actions and changes
  async account(token) {
    const now = Date.now(), sid = await sha256(token || ''), me = this.visitOf(sid);
    const pw = this.getMeta('pw'), backup = this.getMeta('backup'), hint = this.getMeta('hint');
    this.mainHash();
    const visits = this.sql.exec('SELECT n, started, last, ended, method, ua, acts FROM visits WHERE started > ? ORDER BY n DESC', now - 30 * 86400000).toArray();
    const recent = visits.slice(0, 40).map((v) => ({ ...v, minutes: Math.max(0, Math.round(((v.ended || v.last) - v.started) / 60000)), current: !!me && v.n === me.n,
      actions: this.sql.exec('SELECT at, kind, detail FROM events WHERE visit = ? ORDER BY n ASC LIMIT 40', v.n).toArray() }));
    const count = (q, ...a) => this.sql.exec(q, ...a).one().n;
    return {
      password: pw ? { source: 'dashboard', at: pw.at } : { source: 'deploy', at: null },
      backup: backup ? { set: true, at: backup.at, hint: hint ? hint.text : '' } : { set: false },
      method: me ? me.method : null,
      summary: {
        logins: visits.length, withBackup: visits.filter((v) => v.method === 'backup').length,
        passwordChanges: count("SELECT COUNT(*) AS n FROM events WHERE kind = 'password' AND at > ?", now - 30 * 86400000),
        failsToday: count("SELECT COUNT(*) AS n FROM events WHERE kind = 'fail' AND at > ?", now - 86400000),
        minutes: visits.reduce((t, v) => t + Math.max(0, Math.round(((v.ended || v.last) - v.started) / 60000)), 0),
      },
      days: usageByDay(visits, now, 14),
      visits: recent,
      events: this.sql.exec('SELECT at, kind, detail, visit FROM events ORDER BY n DESC LIMIT 80').toArray(),
    };
  }

  // ---- site switches: maintenance mode and games paused for players
  async settings() { const s = this.getMeta('settings'); return s ? { maintenance: !!s.maintenance, msg: s.msg || '', off: s.off || [], at: s.at || null } : { maintenance: false, msg: '', off: [], at: null }; }
  async setSettings(token, b) {
    const s = { ...cleanSettings(b), at: Date.now() };
    this.putMeta('settings', s);
    const v = this.visitOf(await sha256(token || ''));
    if (v) this.sql.exec('UPDATE visits SET acts = acts + 1 WHERE n = ?', v.n);
    this.event('settings', describeSettings(s), v ? v.n : null);
    return { ok: true, settings: await this.settings() };
  }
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
