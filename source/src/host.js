// Organiser controller: builds the game script from the quiz bank and sends signed organiser actions.
// The game itself runs on the shared schedule (core.js), so closing this tab does not stop it.
import { THEMES, buildGame, reshuffleRemaining, toGameQ, mixLabel, MAX_PER_ROUND } from './questions.js';
import { shownIds, TEAM_IDS, MAX_TEAMS } from './core.js';

const gid = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pidNew = () => 'h' + Math.random().toString(36).slice(2, 9);

export function splitQs(qs) {   // game questions → public part + answer key
  const pub = [], key = {};
  for (const q of qs) { pub.push({ id: q.id, round: q.round, kind: q.kind, secs: q.secs, mult: q.mult, risk: q.risk, pub: q.pub }); key[q.id] = q.ans; }
  return { pub, key };
}
function planOf(qs) {
  const plan = [];
  for (const t of THEMES) { const n = qs.filter((q) => q.round === t.id).length; if (n) plan.push({ id: t.id, name: t.name, short: t.short, icon: t.icon, count: n, secs: qs.find((q) => q.round === t.id).secs }); }
  return plan;
}

export class HostController {
  // hooks: { getBank(), getPlayed(), markPlayed(ids), unmarkPlayed(ids) }
  constructor(room, cfg, hooks) { this.room = room; this.cfg = cfg; this.hooks = hooks; }
  get script() { return this.room.script; }
  view() { return this.room.view(); }

  makeQueue(carry, keepGid) {
    const { qs } = buildGame(this.hooks.getBank(), this.cfg.plan, this.hooks.getPlayed(), this.cfg.diffs, this.cfg.mix, this.cfg.secs);
    const { pub, key } = splitQs(qs);
    const rounds = [];
    for (const t of THEMES) { const n = qs.filter((q) => q.round === t.id).length, want = Math.min(MAX_PER_ROUND, this.cfg.plan[t.id] || 0); if (n || want) rounds.push({ id: t.id, name: t.name, icon: t.icon, count: n, want }); }
    const india = qs.filter((q) => q.pub.region === 'india').length;
    const prev = this.script;
    return {
      gid: keepGid && prev ? prev.gid : gid(), v: keepGid && prev ? prev.v + 1 : 1, room: this.cfg.room, title: this.cfg.title,
      teams: (prev && keepGid ? prev.teams : this.cfg.teams).map((t) => ({ id: t.id, name: t.name })), roster: this.cfg.roster, maxPlayers: this.cfg.maxPlayers, teamMode: this.cfg.teamMode,
      diffs: this.cfg.diffs, mix: this.cfg.mix, mode: this.cfg.mode || 'trivia', label: mixLabel(this.cfg.mix, this.cfg.diffs),
      revealMs: (this.cfg.revealSecs || 8) * 1000, qs: pub, key, plan: planOf(qs),
      queue: { total: qs.length, rounds, short: rounds.filter((r) => r.count < r.want), india, global: qs.length - india, at: Date.now() },
      carry: carry || (prev && keepGid ? prev.carry : {}), createdAt: Date.now(),
    };
  }
  async openLobby(carry) { await this.room.publishScript(this.makeQueue(carry, false)); }
  // "Shuffle Questions": a new random draw in the lobby; mid-game, only questions not shown yet are redrawn.
  async shuffleQuestions() {
    const S = this.view(); if (!S || S.phase === 'final') return false;
    if (S.phase === 'lobby') { await this.room.publishScript({ ...this.makeQueue(null, true), teams: S.teams.map((t) => ({ id: t.id, name: t.name })) }); return true; }
    const from = S.phase === 'intro' ? S.i + 1 : S.i + 1;
    const sc = this.script; if (from >= sc.qs.length) return false;
    const full = sc.qs.map((q) => ({ ...q, ans: sc.key[q.id] }));
    const next = reshuffleRemaining(this.hooks.getBank(), full, from, this.hooks.getPlayed(), this.cfg.diffs, this.cfg.mix, this.cfg.secs);
    const { pub, key } = splitQs(next.map((q, k) => (k < from ? full[k] : q)));
    await this.room.publishScript({ ...sc, v: sc.v + 1, qs: pub, key: { ...sc.key, ...key } });
    // questions swapped out were reserved at the start but never shown: give them back
    const keep = new Set(pub.map((q) => q.id)); const dropped = sc.qs.slice(from).map((q) => q.id).filter((id) => !keep.has(id));
    if (dropped.length && this.hooks.unmarkPlayed) this.hooks.unmarkPlayed(dropped);
    if (this.hooks.markPlayed) this.hooks.markPlayed(pub.slice(from).map((q) => q.id));
    await this.room.hostEvent('shuffleQs');
    return true;
  }
  async bankChanged() { const S = this.view(); if (S && S.phase === 'lobby') await this.room.publishScript({ ...this.makeQueue(null, true), teams: S.teams.map((t) => ({ id: t.id, name: t.name })) }); }
  async start() {
    const S = this.view(); if (!S || S.phase !== 'lobby' || !this.script.qs.length) return false;
    this.hooks.markPlayed(this.script.qs.map((q) => q.id));     // reserved now; unshown ones are handed back if the game ends early
    await this.room.hostEvent('start'); return true;
  }
  async next() { const S = this.view(); if (S && S.segId) await this.room.hostEvent('adv', { seg: S.segId }); }
  async end() { await this.room.hostEvent('end'); }
  async addPlayer(name, team, pts) {
    const S = this.view(); name = String(name || '').trim();
    if (!name) return 'Enter a name.';
    if (Object.values(S.players).some((p) => p.name.toLowerCase() === name.toLowerCase())) return `${name} is already in the game.`;
    await this.room.hostEvent('add', { name, team, pts: Number(pts) || 0, newPid: pidNew() }); return null;
  }
  async addTeam(name, pts) {
    const S = this.view(); if (S.teams.length >= MAX_TEAMS) return `Up to ${MAX_TEAMS} teams.`;
    name = String(name || '').trim(); if (S.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) return 'That team name is taken.';
    const id = TEAM_IDS.find((x) => !S.teams.some((t) => t.id === x));
    await this.room.hostEvent('addTeam', { team: id, name: name || 'Team ' + id, pts: Number(pts) || 0 }); return null;
  }
  async move(pid, team) { await this.room.hostEvent('move', { target: pid, team }); }
  async kick(pid) { await this.room.hostEvent('kick', { target: pid }); }
  async unkick(pid) { await this.room.hostEvent('unkick', { target: pid }); }
  async shuffleTeams() {
    const S = this.view(); const ids = S.teams.map((t) => t.id);
    const free = Object.keys(S.players).filter((pid) => { const r = S.roster.find((x) => x.name === S.players[pid].name); return !(r && r.team); });
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    const assign = {}; free.forEach((pid, k) => { assign[pid] = ids[k % ids.length]; });
    await this.room.hostEvent('shuffleTeams', { assign });
  }
  // after a game: hand back questions that were reserved but never shown (game ended early)
  reconcile() {
    const S = this.view(); if (!S || S.phase !== 'final' || this.reconciled === this.script.gid) return;
    this.reconciled = this.script.gid;
    const shown = new Set(shownIds(this.script, this.room.log(), this.room.now()));
    const unshown = this.script.qs.map((q) => q.id).filter((id) => !shown.has(id));
    if (unshown.length && this.hooks.unmarkPlayed) this.hooks.unmarkPlayed(unshown);
  }
  async playAgain() {
    const S = this.view(); this.reconcile();
    const carry = {}; for (const [pid, p] of Object.entries(S.players)) if (!p.placeholder) carry[pid] = { name: p.name, team: p.team };
    this.cfg.teams = S.teams.map((t) => ({ id: t.id, name: t.name }));
    await this.room.publishScript(this.makeQueue(carry, false));
  }
  setCfg(patch) { this.cfg = { ...this.cfg, ...patch }; }
}
export { toGameQ };
