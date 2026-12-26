// Raxy-Gaming.PK Daily Challenge: one Durable Object. Ten questions a day, the same for everyone (India time),
// one attempt per player, scored and timed by the server, with a daily leaderboard.
//  • questions come from free public trivia sites, fetched once a day by the server, and never repeat an earlier
//    day's question; if the sites can't be reached, unused public practice questions fill in (never the private bank)
//  • the answer key never leaves the server; each question is sent only after the previous one is answered,
//    and the time to answer is measured here
//  • one run per player id per day; at most a few runs per network per day; guests prove their id with their
//    device key, like everywhere else
//  • streaks (days in a row with a finished run) and a weekly board (Monday to Sunday, India time); boards show
//    names and scores only, never player ids
import { DurableObject } from 'cloudflare:workers';
import { validPid, validKey } from './schema.js';
import { sha256, json } from './security.js';
import { checkName } from './lobby.js';
import DEMO_BANK from '../data/demo_bank.json';
import { fetchFresh, pickFresh, toDaily } from './refresh.js';
import { weekOf, nextStreak, liveStreak, fromHistory } from './streak.js';

export const DAILY_COUNT = 10, DAILY_SECS = 15;
const GRACE_MS = 1500, RUNS_PER_NET = 6, BOARD = 20, WEEK_BOARD = 10, RATE = 2, BURST = 15;

// the day in India (UTC+5:30), as YYYY-MM-DD
export const dayOf = (t) => new Date(t + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
// a fixed shuffle for the day, so everyone gets the same order
function seeded(day) { let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
function shuffle(list, rnd) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const plain = (s, n) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) : '');

export function fromPractice(day) {
  const rnd = seeded(day);
  return shuffle(DEMO_BANK.questions.filter((q) => q.format !== 'tf' && Array.isArray(q.options) && q.options.length === 4), rnd);   // bank-shaped, in a fixed order for the day
}
const publicQ = (q, i) => ({ i, prompt: q.prompt, emoji: q.emoji || '', options: q.options, category: q.category, secs: DAILY_SECS, of: DAILY_COUNT });
export const points = (correct, ms) => (correct ? 100 + Math.round(50 * Math.max(0, 1 - ms / (DAILY_SECS * 1000))) : 0);

export class Daily extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.buckets = new Map();
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, qs TEXT NOT NULL, source TEXT NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS keys (pid TEXT PRIMARY KEY, pkh TEXT NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS seen (fp TEXT PRIMARY KEY, day TEXT NOT NULL)`);   // every question ever used, so no day repeats another
    sql.exec(`CREATE TABLE IF NOT EXISTS runs (day TEXT NOT NULL, pid TEXT NOT NULL, iph TEXT NOT NULL, name TEXT NOT NULL, qi INTEGER NOT NULL, score INTEGER NOT NULL, ms INTEGER NOT NULL, right INTEGER NOT NULL, served INTEGER NOT NULL, done INTEGER NOT NULL, PRIMARY KEY (day, pid))`);
    sql.exec(`CREATE INDEX IF NOT EXISTS runs_pid ON runs (pid, day)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS streaks (pid TEXT PRIMARY KEY, last TEXT NOT NULL, n INTEGER NOT NULL, best INTEGER NOT NULL)`);
  }
  now() { return Date.now(); }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }

  async questions(day, candidates) {
    const row = this.sql('SELECT qs, source FROM days WHERE day = ?', day)[0];
    if (row) return { qs: JSON.parse(row.qs), source: row.source };
    const seen = new Set(this.sql('SELECT fp FROM seen').map((r) => r.fp));
    let list = candidates, source = 'public trivia sites';
    if (!list) { try { list = (await fetchFresh(this.env)).questions; } catch { list = []; } }
    let qs = pickFresh(list || [], seen);
    if (qs.length < DAILY_COUNT) {   // the sites were down or ran dry: unused practice questions fill in, then the least recently used
      const more = pickFresh(fromPractice(day), new Set([...seen, ...qs.map((q) => q.fp)]), DAILY_COUNT - qs.length);
      qs = qs.concat(more); source = qs.length ? (more.length === qs.length ? 'practice set' : 'mixed') : 'practice set';
      if (qs.length < DAILY_COUNT) {
        const old = this.sql('SELECT fp FROM seen ORDER BY day ASC').map((r) => r.fp), have = new Set(qs.map((q) => q.fp));
        const pool = fromPractice(day).map(toDaily).filter((q) => q.a >= 0 && !have.has(q.fp)).sort((x, y) => old.indexOf(x.fp) - old.indexOf(y.fp));
        qs = qs.concat(pool.slice(0, DAILY_COUNT - qs.length));
      }
    }
    for (const q of qs) this.sql('INSERT INTO seen (fp, day) VALUES (?, ?) ON CONFLICT(fp) DO UPDATE SET day = excluded.day', q.fp, day);
    this.sql('INSERT OR IGNORE INTO days (day, qs, source) VALUES (?, ?, ?)', day, JSON.stringify(qs), source);
    this.sql('DELETE FROM days WHERE day < ?', dayOf(this.now() - 8 * 86400000));
    return this.questions(day);
  }
  board(day) {
    const rows = this.sql('SELECT name, score, ms, right FROM runs WHERE day = ? AND done = 1 ORDER BY score DESC, ms ASC LIMIT ?', day, BOARD);
    const played = this.sql('SELECT COUNT(*) AS n FROM runs WHERE day = ? AND done = 1', day)[0].n;
    return { board: rows, played };
  }
  // this week's totals (Monday to Sunday): names, points, days played; "me" marks the asking player's row, no ids
  week(day, pid) {
    const { from, to } = weekOf(day);
    const rows = this.sql('SELECT pid = ? AS me, name, MAX(day) AS last, SUM(score) AS score, COUNT(*) AS days, SUM(right) AS right, SUM(ms) AS ms FROM runs WHERE day >= ? AND day <= ? AND done = 1 GROUP BY pid ORDER BY score DESC, ms ASC LIMIT ?', String(pid || ''), from, to, WEEK_BOARD);
    const players = this.sql('SELECT COUNT(DISTINCT pid) AS n FROM runs WHERE day >= ? AND day <= ? AND done = 1', from, to)[0].n;
    return { from, to, players, board: rows.map((r) => ({ name: r.name, score: r.score, days: r.days, right: r.right, ...(r.me ? { me: true } : {}) })) };
  }
  streakRow(pid) { return this.sql('SELECT last, n, best FROM streaks WHERE pid = ?', pid)[0] || null; }
  streakOf(pid, day) { const row = validPid(pid) ? this.streakRow(pid) : null; return { n: liveStreak(row, day), best: row ? row.best : 0, today: !!row && row.last === day }; }
  // a finished run adds a day to the player's streak (players from before streaks were kept get theirs rebuilt once)
  addToStreak(pid, day) {
    const before = this.streakRow(pid) || fromHistory(this.sql('SELECT day FROM runs WHERE pid = ? AND done = 1 AND day < ?', pid, day).map((r) => r.day));
    const row = nextStreak(before, day);
    this.sql('INSERT INTO streaks (pid, last, n, best) VALUES (?, ?, ?, ?) ON CONFLICT(pid) DO UPDATE SET last = excluded.last, n = excluded.n, best = excluded.best', pid, row.last, row.n, row.best);
    return row;
  }
  rankOf(day, score, ms) { return this.sql('SELECT COUNT(*) AS n FROM runs WHERE day = ? AND done = 1 AND (score > ? OR (score = ? AND ms < ?))', day, score, score, ms)[0].n + 1; }
  // a player proves their id with their device key; a new id is recorded only when it starts a run
  async who(pid, pk, create) {
    if (!validPid(pid) || !validKey(pk)) return false;
    const have = await sha256(pk), row = this.sql('SELECT pkh FROM keys WHERE pid = ?', pid)[0];
    if (row) return row.pkh === have;
    if (!create) return false;
    this.sql('INSERT INTO keys (pid, pkh) VALUES (?, ?)', pid, have); return true;
  }
  limited(ip) {   // requests per network: about 2 a second, bursts of 15
    const now = this.now(), b = this.buckets.get(ip) || { t: now, n: 0 };
    b.n = Math.max(0, b.n - ((now - b.t) / 1000) * RATE); b.t = now; b.n++; this.buckets.set(ip, b);
    if (this.buckets.size > 5000) this.buckets.delete(this.buckets.keys().next().value);
    return b.n > BURST;
  }

  async fetch(req) {
    const url = new URL(req.url), now = this.now(), day = dayOf(now), ip = req.headers.get('x-raxy-ip') || 'local';
    if (req.method === 'GET' && url.pathname === '/info') {
      const pid = url.searchParams.get('pid') || '', mine = validPid(pid) ? this.sql('SELECT name, score, ms, right, done, qi FROM runs WHERE day = ? AND pid = ?', day, pid)[0] : null;
      return json({ day, count: DAILY_COUNT, secs: DAILY_SECS, ...this.board(day), mine: mine ? { ...mine, rank: mine.done ? this.rankOf(day, mine.score, mine.ms) : null } : null,
        streak: this.streakOf(pid, day), week: this.week(day, validPid(pid) ? pid : '') });
    }
    if (req.method === 'POST' && url.pathname === '/prepare' && req.headers.get('x-raxy-internal') === 'nightly') {   // the nightly job only (not reachable from the website)
      let b = {}; try { b = await req.json(); } catch { /* no candidates: fetch here */ }
      const { qs, source } = await this.questions(day, Array.isArray(b.questions) ? b.questions : undefined);
      return json({ day, count: qs.length, source, seen: this.sql('SELECT fp FROM seen').map((r) => r.fp) });
    }
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    if (this.limited(ip)) return json({ error: 'Slow down a little.' }, 429, { 'retry-after': '5' });
    let b; try { b = await req.json(); } catch { return json({ error: 'bad request' }, 400); }
    if (!b || typeof b !== 'object' || !(await this.who(b.pid, b.pk, url.pathname === '/start'))) return json({ error: 'This player id belongs to another device.' }, 403);
    const { qs } = await this.questions(day);

    if (url.pathname === '/start') {
      const nm = checkName(b.name); if (nm.error) return json({ error: nm.error }, 400);
      const run = this.sql('SELECT * FROM runs WHERE day = ? AND pid = ?', day, b.pid)[0];
      if (run && run.done) return json({ error: "You've played today's challenge. Come back tomorrow!", done: true }, 409);
      if (run) {   // a page reload mid-run: carry on with the current question; its clock keeps running
        if (!run.served) this.sql('UPDATE runs SET served = ? WHERE day = ? AND pid = ?', now, day, b.pid);
        return json({ q: publicQ(qs[run.qi], run.qi), score: run.score, servedAt: run.served || now, now });
      }
      const iph = (await sha256('daily:' + ip)).slice(0, 22);
      if (this.sql('SELECT COUNT(*) AS n FROM runs WHERE day = ? AND iph = ?', day, iph)[0].n >= RUNS_PER_NET) return json({ error: 'Too many players from your network today.' }, 429);
      this.sql('INSERT INTO runs (day, pid, iph, name, qi, score, ms, right, served, done) VALUES (?, ?, ?, ?, 0, 0, 0, 0, ?, 0)', day, b.pid, iph, nm.name, now);
      return json({ q: publicQ(qs[0], 0), score: 0, servedAt: now, now });
    }
    if (url.pathname === '/answer') {
      const run = this.sql('SELECT * FROM runs WHERE day = ? AND pid = ?', day, b.pid)[0];
      if (!run || run.done) return json({ error: 'No challenge in progress.' }, 409);
      if (b.i !== run.qi || !run.served) return json({ error: 'That question is already answered.' }, 409);
      const q = qs[run.qi], ms = Math.max(0, now - run.served), late = ms > DAILY_SECS * 1000 + GRACE_MS;
      const a = Number.isInteger(b.a) && b.a >= 0 && b.a < q.options.length ? b.a : -1;
      const correct = !late && a === q.a, pts = points(correct, ms), qi = run.qi + 1, done = qi >= qs.length ? 1 : 0;
      const score = run.score + pts, total = run.ms + Math.min(ms, DAILY_SECS * 1000), right = run.right + (correct ? 1 : 0);
      this.sql('UPDATE runs SET qi = ?, score = ?, ms = ?, right = ?, served = 0, done = ? WHERE day = ? AND pid = ?', qi, score, total, right, done, day, b.pid);   // the next question's clock starts when it is asked for
      const out = { correct, late, answer: q.a, fact: q.fact || '', pts, score, right };
      if (done) {
        const st = this.addToStreak(b.pid, day);
        return json({ ...out, final: { score, right, of: qs.length, ms: total, rank: this.rankOf(day, score, total), ...this.board(day), streak: st.n, best: st.best, week: this.week(day, b.pid) } });
      }
      return json({ ...out, more: true });
    }
    if (url.pathname === '/next') {
      const run = this.sql('SELECT * FROM runs WHERE day = ? AND pid = ?', day, b.pid)[0];
      if (!run || run.done) return json({ error: 'No challenge in progress.' }, 409);
      if (!run.served) this.sql('UPDATE runs SET served = ? WHERE day = ? AND pid = ?', now, day, b.pid);
      return json({ q: publicQ(qs[run.qi], run.qi), score: run.score, servedAt: run.served || now, now });
    }
    return json({ error: 'not found' }, 404);
  }
}
