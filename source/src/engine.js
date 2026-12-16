// Host-side game engine. The organiser's browser is the referee: it owns the answers,
// checks every guess, keeps scores and publishes the public game state to everyone.
import { THEMES, themeOf, buildGame, reshuffleRemaining, isCorrect, streakMult, RISK_LOSS } from './questions.js';

const HB_TIMEOUT = 15000, INTRO_MS = 3800, AUTO_NEXT_MS = 8000;
export const TEAM_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const REACT = {
  all: ['Full marks! Is this a team of geniuses?', 'Everyone got it. Suspicious…', 'Shabaash, all of you!', 'Too easy for this lot'],
  most: ['Big brain energy!', 'Arre wah! Most of you nailed it', 'Somebody give them a raise', 'Sharp crowd today'],
  some: ['A few heroes saved the day', 'Close fight on that one', 'Half the room is googling now', 'Respect to the ones who knew'],
  none: ['Bilkul galat! Every single one', 'Even the intern knew that…', 'Ouch. Let\'s circle back on that one', 'Nobody? Not even a lucky guess?'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class HostEngine {
  // hooks: { getBank(), getPlayed(), markPlayed(id) } (not saved; passed again on resume)
  constructor(net, cfg, saved, hooks) {
    this.net = net; this.cfg = cfg; this.hooks = hooks || {}; this.listeners = new Set(); this.seq = 0;
    if (saved) { Object.assign(this, saved); this.net = net; this.cfg = cfg; this.hooks = hooks || {}; this.listeners = new Set(); }
    else {
      this.qs = []; this.ans = {}; this.lastSeen = {}; this.kicked = [];
      const teams = (cfg.teams || []).slice(0, TEAM_IDS.length);
      this.s = {
        v: 3, room: cfg.room, title: cfg.title, phase: 'lobby', teams, teamMode: cfg.teamMode, maxPlayers: cfg.maxPlayers,
        roster: cfg.roster, players: {}, q: null, intro: null, answered: {}, risked: {}, reveal: null,
        scores: Object.fromEntries(teams.map((t) => [t.id, 0])), bonus: Object.fromEntries(teams.map((t) => [t.id, 0])),
        rejects: {}, kicked: [], feed: [], autoNext: !!cfg.autoNext, total: 0, i: -1, plan: [], roundStats: {}, queue: null, diffs: cfg.diffs || [], hostAt: Date.now(),
      };
      this.prepare(true);
    }
    this.unsub = this.net.sub('a', (m) => m && this.onAction(m));
    this.timer = setInterval(() => this.tick(), 250);
    this.publish(true);
  }
  destroy(clear) { clearInterval(this.timer); this.unsub && this.unsub(); if (clear) this.net.pub('s', null, true); }
  snapshot() { return { s: this.s, qs: this.qs, ans: this.ans, lastSeen: {}, kicked: this.kicked, seq: this.seq, qStart: this.qStart, qEnd: this.qEnd, pendingQ: this.pendingQ, introUntil: this.introUntil }; }
  onChange(fn) { this.listeners.add(fn); fn(this.s); return () => this.listeners.delete(fn); }

  publish(now) { this.s.hostAt = Date.now(); if (now) return this.flush(); clearTimeout(this.pubT); this.pubT = setTimeout(() => this.flush(), 120); }
  flush() {
    this.s.seq = ++this.seq; this.lastPub = Date.now();
    this.net.pub('s', this.s, true);
    this.listeners.forEach((fn) => fn(this.s));
    try { this.cfg.save && this.cfg.save(this.snapshot()); } catch { /* storage off */ }
  }
  log(text) { this.s.feed = [{ at: Date.now(), text }, ...this.s.feed].slice(0, 12); }

  // ---- helpers
  teamIds() { return this.s.teams.map((t) => t.id); }
  isTeam(id) { return this.teamIds().includes(id); }
  members(team, onlineOnly) { return Object.entries(this.s.players).filter(([, p]) => p.team === team && (!onlineOnly || p.online)); }
  joinedCount() { return Object.values(this.s.players).filter((p) => !p.placeholder || p.online).length; }
  rosterEntry(name) { return this.s.roster.find((r) => r.name.toLowerCase() === String(name).toLowerCase()); }
  teamCap() { return Math.ceil(this.s.maxPlayers / Math.max(1, this.s.teams.length)); }
  teamName(t) { const x = this.s.teams.find((tt) => tt.id === t); return x ? x.name : 'Team ' + t; }
  smallestTeam(except) { const ids = this.teamIds().filter((t) => t !== except); return ids.sort((a, b) => this.members(a).length - this.members(b).length)[0] || null; }

  // ---- question queue
  played() { return this.hooks.getPlayed ? this.hooks.getPlayed() : new Set(); }
  bank() { return this.hooks.getBank ? this.hooks.getBank() : { questions: [] }; }
  summarise() {
    const rounds = [];
    for (const t of THEMES) { const n = this.qs.filter((q) => q.round === t.id).length; const want = Math.min(20, this.cfg.plan[t.id] || 0); if (n || want) rounds.push({ id: t.id, name: t.name, icon: t.icon, count: n, want }); }
    this.s.queue = { total: this.qs.length, rounds, short: rounds.filter((r) => r.count < r.want), at: Date.now() };
  }
  // Draw a fresh, never-played question queue (lobby only).
  prepare(silent) {
    if (this.s.phase !== 'lobby' && this.s.phase !== 'final') return false;
    const { qs } = buildGame(this.bank(), this.cfg.plan, this.played(), this.cfg.diffs);
    this.qs = qs; this.summarise();
    if (!silent) { this.log('Question queue shuffled'); this.publish(true); }
    return qs.length > 0;
  }
  // "Shuffle Questions": in the lobby, a brand-new random draw; mid-game, every question not shown yet is redrawn
  // within its own round. Scores, round order and the current question stay as they are.
  shuffleQuestions() {
    if (this.s.phase === 'lobby') return this.prepare(false);
    if (this.s.phase === 'final') return false;
    const from = this.s.phase === 'intro' ? (this.pendingQ != null ? this.pendingQ : this.s.i + 1) : this.s.i + 1;
    if (from >= this.qs.length) return false;
    this.qs = reshuffleRemaining(this.bank(), this.qs, from, this.played(), this.cfg.diffs);
    this.log(`Shuffled the ${this.qs.length - from} questions still to come`);
    this.publish(true);
    return true;
  }
  // New questions arrived (fetched online): redraw the lobby queue so they can be used.
  bankChanged() { if (this.s.phase === 'lobby') { this.prepare(true); this.publish(true); } }

  // ---- player actions
  onAction(m) {
    const pid = String(m.pid || '').slice(0, 40); if (!pid) return;
    if (this.kicked.includes(pid) && m.t !== 'bye') return;
    const p = this.s.players[pid];
    if (m.t === 'hb' || m.t === 'hello') { this.lastSeen[pid] = Date.now(); if (p && !p.online) { p.online = true; this.log(`${p.name} is back`); this.publish(); } return; }
    if (m.t === 'bye') { if (p && p.online) { p.online = false; this.log(`${p.name} left`); this.publish(); } return; }
    if (m.t === 'join') return this.join(pid, String(m.name || '').trim().slice(0, 40), m.team);
    if (m.t === 'team' && p && this.s.teamMode === 'choose' && this.s.phase === 'lobby') {
      const forced = this.rosterEntry(p.name); if (forced && forced.team) return;
      if (this.isTeam(m.team) && this.members(m.team).length < this.teamCap()) { p.team = m.team; this.publish(); }
      return;
    }
    if (m.t === 'ans' && p && this.s.phase === 'question' && this.s.q && m.i === this.s.q.i && p.team && !this.ans[pid]) {
      const q = this.qs[this.s.i];
      this.ans[pid] = { a: String(m.a == null ? '' : m.a).slice(0, 80), at: Date.now(), risk: !!(q && q.risk && m.risk) };
      this.s.answered[pid] = true; if (this.ans[pid].risk) this.s.risked[pid] = true; this.lastSeen[pid] = Date.now();
      this.publish();
    }
  }
  join(pid, name, team) {
    this.lastSeen[pid] = Date.now(); delete this.s.rejects[pid];
    if (!name) return;
    const entry = this.s.roster.length ? this.rosterEntry(name) : { name, team: null };
    if (!entry) { this.s.rejects[pid] = 'That name is not on the player list.'; return this.publish(); }
    name = entry.name;
    const holder = Object.entries(this.s.players).find(([id, pl]) => id !== pid && pl.name.toLowerCase() === name.toLowerCase());
    if (holder) {
      if (holder[1].online) { this.s.rejects[pid] = `${name} is already playing on another device.`; return this.publish(); }
      const wasPlaceholder = holder[1].placeholder;
      this.s.players[pid] = { ...holder[1], online: true, placeholder: false }; delete this.s.players[holder[0]];
      if (this.s.answered[holder[0]]) { this.s.answered[pid] = true; delete this.s.answered[holder[0]]; }
      if (this.ans[holder[0]]) { this.ans[pid] = this.ans[holder[0]]; delete this.ans[holder[0]]; }
      this.log(wasPlaceholder ? `${name} joined ${this.teamName(this.s.players[pid].team)}` : `${name} rejoined`); return this.publish();
    }
    if (this.s.players[pid]) { const p = this.s.players[pid]; if (p.name !== name && this.s.phase === 'lobby') p.name = name; p.online = true; return this.publish(); }
    if (this.joinedCount() >= this.s.maxPlayers) { this.s.rejects[pid] = `The game is full (${this.s.maxPlayers} players).`; return this.publish(); }
    let t = entry.team && this.isTeam(entry.team) ? entry.team : null;
    if (!t) {
      if (this.s.teamMode === 'auto' || (this.s.teamMode === 'choose' && !this.isTeam(team))) t = this.smallestTeam();
      else if (this.s.teamMode === 'choose') t = this.members(team).length < this.teamCap() ? team : this.smallestTeam(team);
    }
    const late = this.s.phase !== 'lobby' && this.s.phase !== 'final';
    this.s.players[pid] = { name, team: t, online: true, score: 0, streak: 0, best: 0, correct: 0, joinedAt: Date.now(), late };
    this.log(`${name} joined${t ? ' ' + this.teamName(t) : ''}${late ? ' mid-game' : ''}`);
    this.recount(); this.publish();
  }

  // ---- organiser controls
  move(pid, team) { const p = this.s.players[pid]; if (!p) return; p.team = team; this.log(`${p.name} moved to ${team ? this.teamName(team) : 'waiting'}`); this.recount(); this.publish(); }
  kick(pid) { const p = this.s.players[pid]; if (!p) return; this.kicked.push(pid); this.s.kicked = this.kicked.slice(-50); delete this.s.players[pid]; delete this.s.answered[pid]; this.log(`${p.name} was removed`); this.recount(); this.publish(); }
  shuffleTeams() {
    const free = Object.entries(this.s.players).filter(([, p]) => !(this.rosterEntry(p.name) || {}).team);
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    for (const [, p] of free) p.team = null;
    for (const [, p] of free) p.team = this.smallestTeam();
    this.log('Teams shuffled'); this.recount(); this.publish();
  }
  // Add a player at any time, even mid-question. They show on the leaderboard at once with their starting points;
  // when that person opens the game link and picks their name, they take over this spot.
  addPlayer(name, team, startPts) {
    name = String(name || '').trim().slice(0, 40); if (!name) return 'Enter a name.';
    if (Object.values(this.s.players).some((p) => p.name.toLowerCase() === name.toLowerCase())) return `${name} is already in the game.`;
    if (!this.isTeam(team)) team = this.smallestTeam();
    const pts = Math.max(0, Math.min(100000, Math.round(Number(startPts) || 0)));
    if (this.s.roster.length && !this.rosterEntry(name)) this.s.roster = [...this.s.roster, { name, team: null }];
    const pid = 'h' + Math.random().toString(36).slice(2, 9);
    this.s.players[pid] = { name, team, online: false, placeholder: true, score: pts, start: pts, streak: 0, best: 0, correct: 0, joinedAt: Date.now(), late: this.s.phase !== 'lobby' };
    this.log(`${name} added to ${this.teamName(team)}${pts ? ` with ${pts} points` : ''}`);
    this.recount(); this.publish(true);
    return null;
  }
  addTeam(name, startPts) {
    if (this.s.teams.length >= TEAM_IDS.length) return `Up to ${TEAM_IDS.length} teams.`;
    const id = TEAM_IDS.find((x) => !this.isTeam(x));
    name = String(name || '').trim().slice(0, 30) || 'Team ' + id;
    if (this.s.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return 'That team name is taken.';
    const pts = Math.max(0, Math.min(100000, Math.round(Number(startPts) || 0)));
    this.s.teams = [...this.s.teams, { id, name, start: pts }];
    this.s.bonus[id] = pts; this.s.scores[id] = pts;
    this.log(`New team: ${name}${pts ? ` (starts on ${pts})` : ''}`);
    this.recount(); this.publish(true);
    return null;
  }
  setAuto(v) { this.s.autoNext = !!v; this.publish(); }
  start() {
    if (!this.qs.length) this.prepare(true);
    if (!this.qs.length) { this.s.startError = 'No unplayed questions left for this setup. Fetch new questions online, change the difficulty, or reset the history.'; this.publish(true); return false; }
    delete this.s.startError;
    for (const p of Object.values(this.s.players)) { p.score = p.start || 0; p.streak = 0; p.best = 0; p.correct = 0; p.late = false; }
    this.s.bonus = Object.fromEntries(this.s.teams.map((t) => [t.id, t.start || 0]));
    this.s.total = this.qs.length; this.s.i = -1; this.s.history = []; this.s.roundStats = {};
    this.recount(); this.buildPlan();
    this.log(this.s.queue && this.s.queue.short.length ? `Game started with ${this.qs.length} questions (some rounds are shorter: not enough unplayed questions)` : 'Game started!');
    this.next();
    return true;
  }
  buildPlan() {
    let start = 0; this.s.plan = [];
    for (const t of THEMES) { const n = this.qs.filter((q) => q.round === t.id).length; if (n) { this.s.plan.push({ id: t.id, name: t.name, short: t.short, icon: t.icon, count: n, start }); start += n; } }
  }
  next() {
    const i = this.s.i + 1;
    if (i >= this.qs.length) return this.finish();
    const q = this.qs[i];
    if (i === 0 || this.qs[i - 1].round !== q.round) {
      const t = themeOf(q.round), k = this.s.plan.findIndex((r) => r.id === q.round);
      this.s.phase = 'intro'; this.s.i = i - 1; this.s.reveal = null; this.s.q = null;
      this.s.intro = { id: t.id, name: t.name, icon: t.icon, kind: t.kind, blurb: t.blurb, secs: t.secs, mult: t.mult, risk: !!t.risk, n: k + 1, of: this.s.plan.length, count: this.s.plan[k].count };
      this.introUntil = Date.now() + INTRO_MS; this.pendingQ = i;
      return this.publish(true);
    }
    this.showQuestion(i);
  }
  showQuestion(i) {
    const q = this.qs[i], t = themeOf(q.round), r = this.s.plan.find((x) => x.id === q.round);
    this.ans = {}; this.s.i = i; this.s.answered = {}; this.s.risked = {}; this.s.reveal = null; this.s.intro = null; this.s.phase = 'question'; this.pendingQ = null;
    this.qStart = Date.now(); this.qEnd = this.qStart + q.secs * 1000;
    this.s.q = { i, n: i + 1, total: this.qs.length, round: q.round, roundName: t.name, roundShort: t.short, icon: t.icon, mult: q.mult, risk: !!q.risk, kind: q.kind, secs: q.secs,
      inRound: i - r.start + 1, roundCount: r.count, ...q.pub };
    this.s.remain = q.secs * 1000;
    if (this.hooks.markPlayed) this.hooks.markPlayed(q.id);   // counts as played once it has been shown
    this.publish(true);
  }
  revealNow() { if (this.s.phase === 'question') this.doReveal(); }
  doReveal() {
    const q = this.qs[this.s.i]; if (!q) return;
    const dur = this.qEnd - this.qStart, correct = [], pts = {}, detail = {}, picks = {};
    for (const [pid, p] of Object.entries(this.s.players)) {
      if (!p.team) continue;
      const a = this.ans[pid];
      if (a) picks[a.a] = (picks[a.a] || 0) + 1;
      if (a && isCorrect(q, a.a)) {
        p.streak = (p.streak || 0) + 1; p.best = Math.max(p.best || 0, p.streak); p.correct = (p.correct || 0) + 1;
        const speed = Math.round(50 * Math.max(0, Math.min(1, (this.qEnd - a.at) / dur)));
        const sm = streakMult(p.streak), rm = a.risk ? 2 : 1;
        pts[pid] = Math.round((100 + speed) * q.mult * sm * rm); p.score += pts[pid];
        detail[pid] = { speed, mult: q.mult, sm, streak: p.streak, risk: a.risk };
        correct.push(pid);
      } else {
        if (a && a.risk) { const loss = Math.min(RISK_LOSS, p.score); pts[pid] = -loss; p.score -= loss; detail[pid] = { risk: true, lost: loss }; }
        if (a || p.online) { if ((p.streak || 0) >= 3) this.log(`${p.name}'s ${p.streak}-answer streak ended`); p.streak = 0; }
      }
    }
    const bonus = {};
    for (const t of this.teamIds()) {
      const on = this.members(t, true);
      if (on.length >= 2 && on.every(([id]) => correct.includes(id))) { bonus[t] = 50 * q.mult; this.s.bonus[t] = (this.s.bonus[t] || 0) + 50 * q.mult; }
    }
    this.recount();
    const playing = Object.values(this.s.players).filter((p) => p.team && p.online).length || 1, ratio = correct.length / playing;
    const fastest = correct.slice().sort((x, y) => this.ans[x].at - this.ans[y].at)[0];
    const hot = correct.filter((id) => (this.s.players[id].streak || 0) >= 3).map((id) => ({ pid: id, streak: this.s.players[id].streak }));
    const risky = Object.entries(this.ans).filter(([, a]) => a.risk).map(([id]) => id);
    this.s.reveal = { show: q.ans.show, why: q.ans.why || '', credit: q.ans.credit || '', correct, pts, detail, bonus, picks, index: q.ans.index, fastest: fastest || null, hot, risky,
      react: pick(ratio >= 1 ? REACT.all : ratio >= 0.6 ? REACT.most : ratio > 0 ? REACT.some : REACT.none) };
    const rs = this.s.roundStats[q.round] || { asked: 0, correct: 0, answers: 0 };
    rs.asked++; rs.correct += correct.length; rs.answers += Object.keys(this.ans).length; this.s.roundStats[q.round] = rs;
    this.s.history = [...(this.s.history || []), { n: this.s.q.n, round: q.round, show: q.ans.show, correct: correct.length }];
    this.s.phase = 'reveal'; this.revealAt = Date.now(); this.s.remain = 0;
    this.publish(true);
  }
  recount() {
    const sc = {};
    for (const t of this.teamIds()) sc[t] = this.s.bonus[t] || 0;
    for (const p of Object.values(this.s.players)) if (p.team && sc[p.team] != null) sc[p.team] += p.score;
    this.s.scores = sc;
  }
  finish() { this.s.phase = 'final'; this.s.q = null; this.s.reveal = null; this.s.intro = null; this.recount(); this.log('Game over!'); this.publish(true); }
  backToLobby() {
    this.s.phase = 'lobby'; this.s.q = null; this.s.reveal = null; this.s.intro = null; this.s.i = -1; this.s.plan = [];
    for (const p of Object.values(this.s.players)) { p.score = 0; p.start = 0; p.streak = 0; p.late = false; }
    this.s.teams = this.s.teams.map((t) => ({ id: t.id, name: t.name }));
    this.s.bonus = Object.fromEntries(this.teamIds().map((t) => [t, 0])); this.recount();
    this.prepare(true); this.publish(true);
  }
  setDiffs(diffs) { this.cfg.diffs = diffs; this.s.diffs = diffs; if (this.s.phase === 'lobby') this.prepare(true); this.publish(true); }

  tick() {
    const now = Date.now(); let changed = false;
    for (const [pid, p] of Object.entries(this.s.players)) {
      if (p.online && now - (this.lastSeen[pid] || 0) > HB_TIMEOUT) { p.online = false; this.log(`${p.name} went offline`); changed = true; }
    }
    if (this.s.phase === 'intro' && now >= (this.introUntil || 0)) return this.showQuestion(this.pendingQ != null ? this.pendingQ : this.s.i + 1);
    if (this.s.phase === 'question') {
      const remain = Math.max(0, this.qEnd - now);
      const playing = Object.entries(this.s.players).filter(([, p]) => p.online && p.team);
      const allIn = playing.length > 0 && playing.every(([id]) => this.s.answered[id]);
      if (remain === 0 || allIn) return this.doReveal();
      if (!this.lastTick || now - this.lastTick >= 1000) { this.lastTick = now; this.s.remain = remain; this.net.pub('t', { seq: ++this.seq, i: this.s.i, remain }); this.listeners.forEach((fn) => fn(this.s)); }
    }
    if (this.s.phase === 'reveal' && this.s.autoNext && now - this.revealAt > AUTO_NEXT_MS) return this.next();
    if (now - (this.lastPub || 0) > 10000) changed = true;
    if (changed) this.publish();
  }
}
