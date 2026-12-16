import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { MultiNet, LocalBus, LocalNet, newRoomCode } from './net.js';
import { HostEngine, TEAM_IDS } from './engine.js';
import { THEMES, DIFFS, DEFAULT_PLAN, MAX_PER_ROUND, RISK_LOSS, getBank, history as playHistory, freshStats, buildGame, online, PLAYED_KEY } from './questions.js';
import { FETCH_ROUNDS, fetchNewQuestions } from './online.js';

/* global __PREVIEW__, __PUBLIC_URL__, __PW_HASH__ */
const APP = 'M&C Trivia';
const DEFAULT_ROSTER = ['Anjum Banu', 'Bharat Kumar', 'Bharath Selvarajan', 'Indira Chivukula', 'Kondapalakala Praveen', 'Mahesh Venkatayya Jala',
  'Mirza Burhanuddin', 'Parshapogu Vijay Paul', 'Rachakonda Gnaneswar', 'Rindu Kondaparthy', 'Sandhya Akkinapalli', 'Saptarshi Roy',
  'Sayantan Sarkar (SAM)', 'Subba Tejasree Gunda', 'Yendru Raj Kumar', 'Zainab Fatima'];
const FUN_NAMES = ['Chai Champions', 'Samosa Squad', 'Deadline Dodgers', 'Ctrl Alt Elite', 'Biryani Brigade', 'Excel-lent Ones', 'Masala Mavericks',
  'Meeting Mutineers', 'Pani Puri Pirates', 'Vada Pav Vikings', 'Tadka Titans', 'Jalebi Jugglers'];
const ALL_DIFFS = DIFFS.map((d) => d.id);
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* off */ } } };
const myPid = () => { let p = store.get('tm-pid'); if (!p) { p = 'p' + Math.random().toString(36).slice(2, 10); store.set('tm-pid', p); } return p; };
const initials = (n) => String(n).replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
const first = (n) => String(n).split(/\s+/)[0];
const teamOf = (s, id) => (s.teams || []).find((t) => t.id === id) || { id, name: 'Team ' + id };
const diffName = (d) => (DIFFS.find((x) => x.id === d) || { name: '' }).name;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
async function sha256hex(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''); }
async function copyText(t) { try { await navigator.clipboard.writeText(t); return true; } catch { try { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } } }

/* ---------- confetti ---------- */
const fx = { canvas: null };
function confetti(from, count = 160) {
  const canvas = fx.canvas; if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr; const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : { left: W / 2 - 40, top: H * 0.3, width: 80, height: 0 };
  const ox = r.left + r.width / 2, oy = r.top + Math.min(r.height, 120) * 0.3, cols = ['#ffc83d', '#3ad1ff', '#ff5c8a', '#7cf29c', '#ffffff', '#b69cff'];
  const ps = Array.from({ length: count }, () => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 6 + Math.random() * 10;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[(Math.random() * cols.length) | 0], round: Math.random() < 0.3 }; });
  const t0 = performance.now();
  const step = (t) => { const age = t - t0; ctx.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += 0.3; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - age / 2600); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.h / 2, 0, 7); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.6); ctx.restore(); }
    if (age < 2700) requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H); };
  requestAnimationFrame(step);
}

/* ---------- small pieces ---------- */
function Av({ name, team, online: on = true, size = 36, done }) {
  return <span className={`av t${team || 'x'}${on ? '' : ' off'}${done ? ' done' : ''}`} style={{ width: size, height: size, fontSize: size * 0.36 }} title={name}>{initials(name)}</span>;
}
function Scoreboard({ s, big }) {
  const teams = s.teams || []; const sc = (t) => (s.scores || {})[t.id] || 0;
  const max = Math.max(1, ...teams.map(sc)); const top = teams.slice().sort((a, b) => sc(b) - sc(a));
  const lead = top.length > 1 && sc(top[0]) > sc(top[1]) ? top[0].id : null;
  return (
    <div className={'sb' + (big ? ' big' : '')} role="group" aria-label="Team scores">
      {teams.map((t) => (
        <div key={t.id} className={'sbt t' + t.id + (lead === t.id ? ' lead' : '')}>
          <span className="sbn">{lead === t.id && <span aria-label="leading">👑 </span>}{t.name}</span>
          <b className="sbs">{sc(t)}</b>
          <span className="sbbar"><i style={{ width: (sc(t) / max) * 100 + '%' }} /></span>
        </div>
      ))}
    </div>
  );
}
function useLeft(remain) {
  const [now, setNow] = useState(Date.now()); const base = useRef({ r: remain, at: Date.now() });
  useEffect(() => { base.current = { r: remain, at: Date.now() }; }, [remain]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 150); return () => clearInterval(t); }, []);
  return Math.max(0, base.current.r - (now - base.current.at));
}
function Countdown({ remain, secs, mult = 1 }) {
  const left = useLeft(remain), frac = secs ? left / (secs * 1000) : 0, s = Math.ceil(left / 1000), C = 2 * Math.PI * 19;
  return (
    <div className={'timerrow' + (s <= 5 ? ' hurry' : '')} role="timer" aria-label={`${s} seconds left`}>
      <div className="ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle className="trk" cx="22" cy="22" r="19" /><circle className="val" cx="22" cy="22" r="19" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - frac) }} /></svg><b>{s}</b></div>
      <div className="tinfo"><span className="bonusnow">Speed bonus +{Math.round(50 * frac) * mult}</span><div className="tbar"><i style={{ width: frac * 100 + '%' }} /></div></div>
    </div>
  );
}
function Conn({ st }) {
  if (!st) return null;
  return <span className={'conn' + (st.up ? '' : ' bad')} title="Live connection">{st.up ? `● Live (${st.up}/${st.total})` : '● Connecting…'}</span>;
}
function Answered({ s }) {
  return (
    <div className="answered">
      {(s.teams || []).map((t) => {
        const mem = Object.entries(s.players).filter(([, p]) => p.team === t.id);
        return (
          <div key={t.id} className={'ansteam t' + t.id}>
            <small>{t.name}{s.phase === 'question' ? ` · ${mem.filter(([id]) => s.answered[id]).length}/${mem.filter(([, p]) => p.online).length} answered` : ''}</small>
            <div className="avs">{mem.length ? mem.map(([id, p]) => <Av key={id} name={p.name} team={t.id} online={p.online} size={28} done={!!s.answered[id]} />) : <em>No one yet</em>}</div>
          </div>
        );
      })}
    </div>
  );
}
function RoundProgress({ s, compact }) {
  const plan = s.plan || []; if (!plan.length) return null;
  const cur = s.q ? s.q.i : s.phase === 'intro' ? s.i + 1 : s.total;
  return (
    <div className={'rprog' + (compact ? ' compact' : '')} aria-label="Game progress">
      {plan.map((r) => {
        const done = cur >= r.start + r.count && !(s.q && s.q.i === r.start + r.count - 1 && s.phase === 'question'), now = cur >= r.start && cur < r.start + r.count;
        return (
          <div key={r.id} className={'rseg' + (done ? ' done' : '') + (now ? ' now' : '')} title={r.name}>
            <span className="rlbl">{r.icon}{compact ? '' : ' ' + (r.short || r.name)}</span>
            <div className="dots">{Array.from({ length: r.count }, (_, k) => { const idx = r.start + k; return <i key={k} className={idx < cur || (idx === cur && s.phase === 'reveal') ? 'on' : idx === cur ? 'cur' : ''} />; })}</div>
          </div>
        );
      })}
    </div>
  );
}
function Leaderboard({ s, limit = 5, me }) {
  const rows = Object.entries(s.players).filter(([, p]) => p.team).sort((x, y) => y[1].score - x[1].score).slice(0, limit);
  if (!rows.length) return null;
  return (
    <div className="lb"><h3>Live leaderboard</h3><ol>{rows.map(([id, p], k) => (
      <li key={id} className={id === me ? 'me' : ''}><span className="rk">{k + 1}</span><Av name={p.name} team={p.team} online={p.online || p.placeholder} size={26} /><span className="nm2">{first(p.name)}{p.late && <em className="newtag">new</em>}</span>
        {(p.streak || 0) >= 2 && <span className="fire" title={`${p.streak} correct in a row`}>🔥{p.streak}</span>}<b>{p.score}</b></li>
    ))}</ol></div>
  );
}
function RoundIntro({ intro }) {
  return (
    <div className={'intro r-' + intro.id} key={intro.id}>
      <p className="kick">Round {intro.n} of {intro.of} · {intro.kind}</p>
      <div className="ibig" aria-hidden="true">{intro.icon}</div>
      <h2>{intro.name}</h2>
      <p className="iblurb">{intro.blurb}</p>
      <div className="ichips"><span>{plural(intro.count, 'question')}</span><span>{intro.secs}s each</span>{intro.mult > 1 && <span className="hot">×{intro.mult} points</span>}
        {intro.risk ? <span className="hot">🎲 Double = ×2 if right, −{RISK_LOSS} if wrong</span> : <span>🔥 streaks multiply points</span>}</div>
    </div>
  );
}
function QMeta({ q }) {
  return (
    <p className="qmeta">
      <span className="kick">{q.icon} {q.roundShort || q.roundName} · {q.inRound}/{q.roundCount}</span>
      {q.difficulty && <span className={'dchip d-' + q.difficulty}>{diffName(q.difficulty)}</span>}
      {q.category && <span className="cat">{q.category}</span>}
      {q.mult > 1 && <span className="multb">×{q.mult}</span>}
    </p>
  );
}
function QBody({ q, onPick, picked, reveal, disabled }) {
  return (
    <div className="qbody">
      {q.big && <div className="emoji" aria-label="Emoji clue">{q.big}</div>}
      {q.letters && <div className="tiles" aria-label={'Letters ' + q.letters.split('').join(' ')}>{q.letters.split('').map((c, i) => <span key={i}>{c}</span>)}</div>}
      {q.tf && <p className="tfask">Fact or fiction?</p>}
      {q.options && (
        <div className={'opts' + (q.tf ? ' tf' : '')}>
          {q.options.map((o, i) => {
            const isRight = reveal && reveal.index === i, isPicked = picked === i;
            const cnt = reveal && reveal.picks ? reveal.picks[i] || 0 : null;
            return (
              <button key={i} type="button" className={'opt o' + i + (isPicked ? ' picked' : '') + (isRight ? ' right' : '') + (reveal && isPicked && !isRight ? ' wrong' : '') + (reveal && !isRight ? ' dim' : '')}
                disabled={disabled || !onPick} onClick={() => onPick && onPick(i)}>
                <span className="ol" aria-hidden="true">{q.tf ? (o === 'Fact' ? '✓' : '✕') : 'ABCD'[i]}</span><span className="ot">{o}</span>{cnt != null && <span className="oc" aria-label={`${cnt} picked this`}>{cnt}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
function Fact({ text, credit }) {
  if (text) return <p className="fact"><span aria-hidden="true">💡</span><span><b>Did you know?</b> {text}</span></p>;
  return credit ? <p className="credit">{credit}</p> : null;
}
function Feed({ s }) { return <ul className="feed" aria-label="Activity">{(s.feed || []).slice(0, 6).map((f, i) => <li key={f.at + '-' + i}>{f.text}</li>)}</ul>; }
function winnerOf(s) {
  const teams = (s.teams || []).slice().sort((a, b) => (s.scores[b.id] || 0) - (s.scores[a.id] || 0));
  if (teams.length < 2) return teams[0] || null;
  return (s.scores[teams[0].id] || 0) > (s.scores[teams[1].id] || 0) ? teams[0] : null;
}
function Podium({ s }) {
  const ranked = Object.entries(s.players).filter(([, p]) => p.team).sort((x, y) => y[1].score - x[1].score);
  const win = winnerOf(s);
  const streaker = ranked.slice().sort((x, y) => (y[1].best || 0) - (x[1].best || 0))[0];
  return (
    <div className="final">
      <p className="kick">Final result</p>
      <h2 className={win ? 't' + win.id : ''}>{win ? `${win.name} win!` : 'It\'s a tie!'}</h2>
      <Scoreboard s={s} big />
      <h3>Top players</h3>
      <ol className="mvp">{ranked.slice(0, 3).map(([id, p], k) => <li key={id}><span className="medal">{['🥇', '🥈', '🥉'][k]}</span><Av name={p.name} team={p.team} size={32} /><b>{p.name}</b><span>{p.score} pts</span></li>)}</ol>
      {streaker && (streaker[1].best || 0) >= 2 && <p className="award">🔥 Longest streak: <b>{streaker[1].name}</b>, {streaker[1].best} in a row</p>}
      {(s.plan || []).length > 0 && (
        <div className="rstats">{s.plan.map((r) => { const st = (s.roundStats || {})[r.id] || { correct: 0, answers: 0 }; const pct = st.answers ? Math.round((st.correct / st.answers) * 100) : 0;
          return <div key={r.id}><span>{r.icon} {r.short || r.name}</span><div className="tbar"><i style={{ width: pct + '%' }} /></div><b>{pct}%</b></div>; })}<p className="small">Correct answers per round</p></div>
      )}
    </div>
  );
}
function DiffPicker({ value, onChange, label = 'Difficulty' }) {
  const toggle = (id) => { const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id]; if (next.length) onChange(ALL_DIFFS.filter((d) => next.includes(d))); };
  return (
    <div className="diffs" role="group" aria-label={label}>
      {DIFFS.map((d) => <button key={d.id} type="button" className={'dbtn d-' + d.id + (value.includes(d.id) ? ' on' : '')} aria-pressed={value.includes(d.id)} onClick={() => toggle(d.id)}>{d.name}</button>)}
    </div>
  );
}

/* ---------- organiser tools: fetch online, add player/team, shuffle ---------- */
function FetchPanel({ initialDiffs, onAdded }) {
  const [round, setRound] = useState('weird'); const [diffs, setDiffs] = useState(initialDiffs && initialDiffs.length ? initialDiffs : ALL_DIFFS);
  const [amount, setAmount] = useState(10); const [busy, setBusy] = useState(false); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  const [stored, setStored] = useState(() => online.get().length); const [confirmClear, setConfirmClear] = useState(false);
  const go = async () => {
    setBusy(true); setErr(''); setRes(null);
    try { const r = await fetchNewQuestions({ roundId: round, diffs, amount, bank: getBank() }); setStored(online.add(r.added)); setRes(r); if (onAdded) onAdded(r.added.length); }
    catch (e) { setErr(e && e.message ? e.message : 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="panel" data-testid="fetchpanel">
      <h3>🌐 Fetch new questions online</h3>
      <p className="small">Pulls fresh questions from The Trivia API and Open Trivia DB. Anything already in your bank, or too close to it, is skipped. New questions are saved in this browser.</p>
      <div className="frow">
        <label><span className="lbl">For round</span><select className="in" value={round} onChange={(e) => setRound(e.target.value)} aria-label="Round to fetch questions for">{FETCH_ROUNDS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label><span className="lbl">How many</span><select className="in" value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="How many questions to fetch">{[5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      </div>
      <span className="lbl">Difficulty</span><DiffPicker value={diffs} onChange={setDiffs} label="Difficulty to fetch" />
      <div className="row"><button type="button" className="b go" onClick={go} disabled={busy}>{busy ? 'Fetching…' : 'Fetch New Questions Online'}</button>
        <span className="small">{stored ? `${stored} fetched questions saved` : ''}</span></div>
      {res && <p className="okmsg" role="status">Fetched {res.fetched} · <b>{res.added.length} new added</b>{res.duplicates ? ` · ${res.duplicates} duplicates skipped` : ''}{res.skipped ? ` · ${res.skipped} unsuitable skipped` : ''}</p>}
      {err && <p className="err" role="alert">{err}</p>}
      {stored > 0 && (confirmClear
        ? <p className="small">Remove all {stored} fetched questions from this browser? <button type="button" className="b sm red" onClick={() => { online.clear(); setStored(0); setConfirmClear(false); if (onAdded) onAdded(0); }}>Remove</button> <button type="button" className="b sm" onClick={() => setConfirmClear(false)}>Cancel</button></p>
        : <button type="button" className="link" onClick={() => setConfirmClear(true)}>Remove fetched questions</button>)}
    </div>
  );
}
function AddPanel({ engine, s }) {
  const smallest = () => (s.teams || []).slice().sort((a, b) => Object.values(s.players).filter((p) => p.team === a.id).length - Object.values(s.players).filter((p) => p.team === b.id).length)[0];
  const [name, setName] = useState(''); const [team, setTeam] = useState(() => (smallest() || {}).id); const [pts, setPts] = useState(0);
  const [tname, setTname] = useState(''); const [tpts, setTpts] = useState(0); const [msg, setMsg] = useState(null);
  const addP = (e) => { e.preventDefault(); const err = engine.addPlayer(name, team, pts); setMsg(err ? { err } : { ok: `${name.trim()} added to ${teamOf(s, team).name}${Number(pts) ? ` with ${pts} points` : ''}. They can join from their phone by picking their name.` }); if (!err) { setName(''); } };
  const addT = (e) => { e.preventDefault(); const err = engine.addTeam(tname, tpts); setMsg(err ? { err } : { ok: `Team "${tname.trim() || 'new team'}" added.` }); if (!err) setTname(''); };
  return (
    <div className="panel" data-testid="addpanel">
      <h3>➕ Add a player or team {s.phase !== 'lobby' && <span className="livepill">live</span>}</h3>
      <p className="small">Works mid-game too: the timer and current question keep going, and the new player shows on the leaderboard straight away.</p>
      <form className="addform" onSubmit={addP}>
        <label><span className="lbl">Player name</span><input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ravi Kumar" aria-label="New player name" /></label>
        <label><span className="lbl">Team</span><select className="in" value={team || ''} onChange={(e) => setTeam(e.target.value)} aria-label="Team for new player">{(s.teams || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label><span className="lbl">Starting points</span><input className="in" type="number" min="0" step="50" value={pts} onChange={(e) => setPts(e.target.value)} aria-label="Starting points for new player" /></label>
        <button className="b go" disabled={!name.trim()}>Add player</button>
      </form>
      <form className="addform" onSubmit={addT}>
        <label><span className="lbl">New team name</span><input className="in" value={tname} onChange={(e) => setTname(e.target.value)} placeholder={FUN_NAMES.find((n) => !(s.teams || []).some((t) => t.name === n)) || 'Team name'} aria-label="New team name" /></label>
        <label><span className="lbl">Starting points</span><input className="in" type="number" min="0" step="50" value={tpts} onChange={(e) => setTpts(e.target.value)} aria-label="Starting points for new team" /></label>
        <button className="b" disabled={(s.teams || []).length >= TEAM_IDS.length}>Add team</button>
      </form>
      {msg && <p className={msg.err ? 'err' : 'okmsg'} role="status">{msg.err || msg.ok}</p>}
    </div>
  );
}
function HostTools({ engine, s, onBank }) {
  const [open, setOpen] = useState(null); const [flash, setFlash] = useState('');
  const shuffle = () => { const ok = engine.shuffleQuestions(); setFlash(ok ? (s.phase === 'lobby' ? 'New random question queue drawn' : 'Upcoming questions shuffled') : 'Nothing left to shuffle'); setTimeout(() => setFlash(''), 2500); };
  const canShuffle = s.phase === 'lobby' || ((s.phase === 'question' || s.phase === 'reveal' || s.phase === 'intro') && (s.phase === 'intro' ? s.i + 1 : s.i + 1) < s.total);
  return (
    <div className="tools" aria-label="Organiser controls">
      <div className="toolbtns">
        <button type="button" className="b" onClick={shuffle} disabled={!canShuffle}>🔀 Shuffle Questions</button>
        <button type="button" className={'b' + (open === 'fetch' ? ' on' : '')} aria-expanded={open === 'fetch'} onClick={() => setOpen(open === 'fetch' ? null : 'fetch')}>🌐 Fetch New Questions Online</button>
        <button type="button" className={'b' + (open === 'add' ? ' on' : '')} aria-expanded={open === 'add'} onClick={() => setOpen(open === 'add' ? null : 'add')}>➕ Add Player / Team</button>
        {flash && <span className="okmsg inline" role="status">{flash}</span>}
      </div>
      {open === 'fetch' && <FetchPanel initialDiffs={s.diffs} onAdded={() => { engine.bankChanged(); onBank && onBank(); }} />}
      {open === 'add' && <AddPanel engine={engine} s={s} />}
    </div>
  );
}
function QueueBox({ s }) {
  const q = s.queue; if (!q) return null;
  return (
    <div className="queue" data-testid="queue">
      <h3>Question queue <span>{plural(q.total, 'question')}, none played before</span></h3>
      <ul>{q.rounds.map((r) => <li key={r.id} className={r.count < r.want ? 'short' : ''}><span>{r.icon} {r.name}</span><b>{r.count}{r.count < r.want ? ` of ${r.want}` : ''}</b></li>)}</ul>
      {q.short.length > 0 && <p className="warn">Not enough unplayed questions for every round. Fetch new questions online, choose more difficulties, or reset the history in setup.</p>}
      <p className="small">Difficulty: {(s.diffs && s.diffs.length ? s.diffs : ALL_DIFFS).map(diffName).join(', ')}</p>
    </div>
  );
}

/* ---------- organiser screen (real game and demo) ---------- */
function HostScreen({ engine, s, link, status, demo, onClose, fresh, onBank }) {
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const cardRef = useRef(null);
  const q = s.q, r = s.reveal;
  const players = Object.entries(s.players);
  const waiting = players.filter(([, p]) => !p.team);
  const notJoined = s.roster.filter((rr) => !players.find(([, p]) => p.name.toLowerCase() === rr.name.toLowerCase()));
  const ready = players.filter(([, p]) => p.team && p.online).length >= 2 && s.queue && s.queue.total > 0;
  const copy = async () => { if (await copyText(link)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } };
  useEffect(() => { if (r && r.correct.length && !demo) confetti(cardRef.current, 90); }, [r && q && q.i]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="host">
      <div className="hbar">
        <div className="hid"><b className="htitle">{s.title}</b> <span className="pillcode">Room {s.room}</span> {demo ? <span className="conn">● Demo with bots</span> : <Conn st={status} />}{fresh && <span className="freshchip" data-testid="freshchip" title="Unplayed questions left in the bank">🧠 {fresh}</span>}</div>
        <div className="hctl">
          {s.phase !== 'lobby' && s.phase !== 'final' && <label className="sw"><input type="checkbox" checked={!!s.autoNext} onChange={(e) => engine.setAuto(e.target.checked)} /> Auto-next</label>}
          {s.phase !== 'lobby' && s.phase !== 'final' && (confirmEnd ? <><button className="b sm red" onClick={() => { setConfirmEnd(false); engine.finish(); }}>End now</button><button className="b sm" onClick={() => setConfirmEnd(false)}>Keep playing</button></> : <button className="b sm" onClick={() => setConfirmEnd(true)}>End game</button>)}
        </div>
      </div>
      {s.phase !== 'final' && <HostTools engine={engine} s={s} onBank={onBank} />}

      {s.phase === 'lobby' && (
        <div className="lobby">
          {!demo && (
            <div className="joinbox">
              <p className="kick">Players join here</p>
              <div className="joinrow"><input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Join link" /><button className="b" onClick={copy}>{copied ? 'Copied!' : 'Copy link'}</button></div>
              <p className="small">Or open the game link and enter room code <b className="code">{s.room}</b></p>
            </div>
          )}
          <div className="lobbygrid">
            <div>
              <div className="teams">
                {s.teams.map((t) => {
                  const mem = players.filter(([, p]) => p.team === t.id);
                  return (
                    <div key={t.id} className={'team t' + t.id}>
                      <h3><span>{t.name}</span> <span className="cnt">{mem.length}</span></h3>
                      {mem.length ? <ul>{mem.map(([id, p]) => (
                        <li key={id}><Av name={p.name} team={t.id} online={p.online || p.placeholder} size={30} /><span className="pn">{p.name}{p.placeholder ? <em> (added, not joined yet)</em> : !p.online && <em> (offline)</em>}</span>
                          <select className="mv" aria-label={`Move ${p.name} to another team`} value={t.id} onChange={(e) => engine.move(id, e.target.value)}>{s.teams.map((tt) => <option key={tt.id} value={tt.id}>{tt.name}</option>)}</select>
                          <button className="ib" title="Remove from game" aria-label={`Remove ${p.name}`} onClick={() => engine.kick(id)}>✕</button></li>
                      ))}</ul> : <p className="empty">Waiting for players…</p>}
                    </div>
                  );
                })}
              </div>
              {waiting.length > 0 && (
                <div className="waiting"><h3>Waiting for a team</h3><ul>{waiting.map(([id, p]) => (
                  <li key={id}><Av name={p.name} size={30} /><span className="pn">{p.name}</span>{s.teams.map((t) => <button key={t.id} className={'b sm tb' + t.id} onClick={() => engine.move(id, t.id)}>{t.name}</button>)}</li>
                ))}</ul></div>
              )}
            </div>
            <QueueBox s={s} />
          </div>
          <div className="lobbyfoot">
            <p className="small">{players.length} of {s.maxPlayers} joined{notJoined.length ? ` · not here yet: ${notJoined.slice(0, 6).map((n) => first(n.name)).join(', ')}${notJoined.length > 6 ? ` +${notJoined.length - 6}` : ''}` : ''}</p>
            <div className="row">
              <button className="b" onClick={() => engine.shuffleTeams()} disabled={players.length < 2}>Shuffle teams</button>
              <button className="b big go" onClick={() => engine.start()} disabled={!ready}>Start the game ▶</button>
            </div>
            {!ready && <p className="small">{s.queue && !s.queue.total ? 'No unplayed questions for this setup. Fetch new questions online or reset the history.' : 'Needs at least 2 online players in teams.'}</p>}
            {s.startError && <p className="err">{s.startError}</p>}
          </div>
          <Feed s={s} />
        </div>
      )}

      {s.phase === 'intro' && s.intro && (
        <div className="stagegrid">
          <div className="qcard"><RoundProgress s={s} /><RoundIntro intro={s.intro} /></div>
          <div className="side"><Scoreboard s={s} /><Leaderboard s={s} /></div>
        </div>
      )}

      {(s.phase === 'question' || s.phase === 'reveal') && q && (
        <div className="stagegrid">
          <div className={'qcard' + (q.risk ? ' risk' : '')} ref={cardRef}>
            <RoundProgress s={s} />
            <QMeta q={q} />
            <h2 className="qtext">{q.prompt}</h2>
            <QBody q={q} reveal={r} />
            {s.phase === 'question' && <Countdown remain={s.remain} secs={q.secs} mult={q.mult} />}
            {s.phase === 'question' && <div className="row"><span className="small">{Object.keys(s.answered).length} answered{q.risk ? ` · 🎲 ${Object.keys(s.risked || {}).length} going double` : ''}</span><button className="b" onClick={() => engine.revealNow()}>Reveal now</button></div>}
            {r && (
              <div className="reveal">
                <p className="answer">Answer: <b>{r.show}</b></p>
                <p className="react">{r.react}</p>
                <Fact text={r.why} credit={r.credit} />
                <p className="small">{r.correct.length ? `${r.correct.length} got it: ${r.correct.map((id) => first((s.players[id] || {}).name || '?')).join(', ')}` : 'Nobody got it!'}{r.fastest && s.players[r.fastest] ? ` · fastest: ${first(s.players[r.fastest].name)}` : ''}</p>
                {q.risk && r.risky && r.risky.length > 0 && <p className="hotline">🎲 {r.risky.map((id) => `${first((s.players[id] || {}).name || '?')} ${r.pts[id] > 0 ? '+' + r.pts[id] : r.pts[id] || 0}`).join('   ')}</p>}
                {r.hot && r.hot.length > 0 && <p className="hotline">{r.hot.map((h) => `🔥 ${first((s.players[h.pid] || {}).name || '?')} ×${h.streak}`).join('   ')}</p>}
                {Object.entries(r.bonus || {}).map(([t, v]) => <p key={t} className={'bonus t' + t}>+{v} team spirit bonus for {teamOf(s, t).name}: everyone got it!</p>)}
                <div className="row"><span className="small">{s.autoNext ? 'Next question in a few seconds…' : ''}</span><button className="b big go" onClick={() => engine.next()}>{q.n === q.total ? 'See the results ▶' : 'Next question ▶'}</button></div>
              </div>
            )}
          </div>
          <div className="side">
            <Scoreboard s={s} />
            <Leaderboard s={s} limit={6} />
            {s.phase === 'question' && <Answered s={s} />}
            <Feed s={s} />
          </div>
        </div>
      )}

      {s.phase === 'final' && (
        <div className="finalwrap">
          <Podium s={s} />
          <div className="row center">
            <button className="b big go" onClick={() => engine.backToLobby()}>Play again (new questions)</button>
            {onClose && <button className="b" onClick={onClose}>Close room</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- player screen ---------- */
function usePlayer(net, pid) {
  const [s, setS] = useState(null); const [remain, setRemain] = useState(0);
  const last = useRef(0), seq = useRef(0);
  const send = useCallback((m) => { seq.current++; net.pub('a', { ...m, pid, id: pid + '-' + seq.current + '-' + Math.random().toString(36).slice(2, 6) }); }, [net, pid]);
  useEffect(() => {
    const u1 = net.sub('s', (m) => { if (!m) { setS((x) => (x ? { ...x, phase: 'closed' } : x)); return; } if ((m.seq || 0) >= last.current) { last.current = m.seq || 0; setS(m); setRemain(m.remain || 0); } });
    const u2 = net.sub('t', (m) => { if (m && typeof m.remain === 'number') setRemain(m.remain); });
    send({ t: 'hello' });
    const hb = setInterval(() => send({ t: 'hb' }), 5000);
    const bye = () => send({ t: 'bye' });
    addEventListener('pagehide', bye);
    return () => { u1(); u2(); clearInterval(hb); removeEventListener('pagehide', bye); };
  }, [net, pid, send]);
  return { s, remain, send };
}

function PlayerScreen({ net, pid, status, demo, suggest }) {
  const { s, remain, send } = usePlayer(net, pid);
  const [name, setName] = useState(store.get('tm-name', '') || suggest || '');
  const [filter, setFilter] = useState('');
  const [team, setTeam] = useState(null);
  const [picked, setPicked] = useState(null); const [sentFor, setSentFor] = useState(-1);
  const [risk, setRisk] = useState(false);
  const [waitLong, setWaitLong] = useState(false);
  const [shake, setShake] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => { const t = setTimeout(() => setWaitLong(true), 9000); return () => clearTimeout(t); }, []);
  const me = s && s.players[pid];
  const qi = s && s.q ? s.q.i : -1;
  const r = s && s.reveal;
  useEffect(() => { setPicked(null); setRisk(false); }, [qi]);
  useEffect(() => {
    if (!r || !me || !me.team) return;
    if (r.correct.includes(pid)) confetti(cardRef.current, 150);
    else { setShake(true); const t = setTimeout(() => setShake(false), 650); return () => clearTimeout(t); }
    return undefined;
  }, [r && qi]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <div className="pcard center"><p className="kick">Connecting…</p><h2>Finding the game</h2>{!demo && <Conn st={status} />}{waitLong && <p className="small">Still waiting. Check the room code, and make sure the organiser has the game open.</p>}</div>;
  if (s.phase === 'closed') return <div className="pcard center"><h2>The organiser closed this game</h2><p className="small">Thanks for playing!</p></div>;
  if ((s.kicked || []).includes(pid)) return <div className="pcard center"><h2>You were removed from this game</h2><p className="small">Ask the organiser if that was a mistake.</p></div>;

  if (!me) {
    const roster = s.roster.length ? s.roster : null;
    const taken = new Set(Object.values(s.players).filter((p) => p.online).map((p) => p.name.toLowerCase()));
    const reserved = Object.values(s.players).find((p) => p.placeholder && p.name === name);
    const list = roster ? roster.filter((x) => x.name.toLowerCase().includes(filter.toLowerCase())) : [];
    const entry = roster && roster.find((x) => x.name === name);
    const needTeam = s.teamMode === 'choose' && !(entry && entry.team) && !reserved;
    const counts = Object.fromEntries((s.teams || []).map((t) => [t.id, Object.values(s.players).filter((p) => p.team === t.id).length]));
    const join = () => { store.set('tm-name', name); send({ t: 'join', name, team }); };
    const live = s.phase !== 'lobby' && s.phase !== 'final';
    return (
      <div className="pcard">
        <p className="kick">{s.title} · Room {s.room}{live ? ' · game in progress' : ''}</p>
        <h2>Who are you?</h2>
        {live && <p className="small">The game has already started. Join now and you'll play from the next question.</p>}
        {roster ? (<>
          {roster.length > 8 && <input className="in" placeholder="Search your name" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search your name" />}
          <div className="names">{list.map((x) => {
            const isTaken = taken.has(x.name.toLowerCase());
            return <button key={x.name} type="button" className={'nm' + (name === x.name ? ' on' : '')} disabled={isTaken} onClick={() => setName(x.name)}><Av name={x.name} team={x.team} size={28} /><span>{x.name}</span>{isTaken && <em>playing</em>}</button>;
          })}</div>
        </>) : <input className="in" placeholder="Your name" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} aria-label="Your name" />}
        {name && needTeam && (<>
          <h3>Pick your team</h3>
          <div className="teampick">{(s.teams || []).map((t) => <button key={t.id} type="button" className={'tp t' + t.id + (team === t.id ? ' on' : '')} onClick={() => setTeam(t.id)}><b>{t.name}</b><span>{counts[t.id]} joined</span></button>)}</div>
        </>)}
        {name && reserved && <p className="small">The organiser added you to <b>{teamOf(s, reserved.team).name}</b>{reserved.score ? ` with ${reserved.score} points` : ''}.</p>}
        {name && !reserved && entry && entry.team && <p className="small">The organiser put you in <b>{teamOf(s, entry.team).name}</b>.</p>}
        <button className="b big go full" disabled={!name || (needTeam && !team)} onClick={join}>Join the game</button>
        {s.rejects && s.rejects[pid] && <p className="err">{s.rejects[pid]}</p>}
      </div>
    );
  }

  const myTeam = me.team ? teamOf(s, me.team) : null;
  const header = (
    <div className={'phead t' + (me.team || 'x')}><Av name={me.name} team={me.team} size={34} />
      <div><b>{first(me.name)}</b><small>{myTeam ? myTeam.name : 'Waiting for a team'} · {me.score} pts{(me.streak || 0) >= 2 ? ` · 🔥${me.streak}` : ''}</small></div>{!demo && <Conn st={status} />}</div>
  );

  if (s.phase === 'lobby') {
    const others = (s.teams || []).filter((t) => t.id !== me.team);
    return (
      <div className="pcard">
        {header}
        <h2>You're in! 🎉</h2>
        <p className="small">{myTeam ? `Team: ${myTeam.name}.` : 'The organiser will put you in a team.'} Waiting for the organiser to start…</p>
        {s.teamMode === 'choose' && me.team && others.length > 0 && <div className="row"><span className="small">Switch team:</span>{others.map((t) => <button key={t.id} className={'b sm tb' + t.id} onClick={() => send({ t: 'team', team: t.id })}>{t.name}</button>)}</div>}
        <div className="pteams">{(s.teams || []).map((t) => (
          <div key={t.id} className={'pteam t' + t.id}><h3>{t.name}</h3><div className="avs">{Object.entries(s.players).filter(([, p]) => p.team === t.id).map(([id, p]) => <span key={id} className="chip"><Av name={p.name} team={t.id} online={p.online} size={24} />{first(p.name)}</span>)}</div></div>
        ))}</div>
        <Feed s={s} />
      </div>
    );
  }
  if (s.phase === 'final') return <div className="pcard">{header}<Podium s={s} /><p className="small center">You scored <b>{me.score}</b> points · {me.correct || 0} correct · best streak {me.best || 0}</p></div>;
  if (s.phase === 'intro' && s.intro) return <div className="pcard">{header}<RoundProgress s={s} compact /><RoundIntro intro={s.intro} /><Scoreboard s={s} /></div>;

  const q = s.q; if (!q) return <div className="pcard center">{header}<h2>Get ready…</h2></div>;
  const iAnswered = !!s.answered[pid] || sentFor === q.i;
  const submit = (val) => { if (iAnswered || !me.team) return; setSentFor(q.i); send({ t: 'ans', i: q.i, a: val, risk: q.risk && risk }); };
  const gotIt = r && r.correct.includes(pid), d = r && r.detail && r.detail[pid];
  const myPts = r && r.pts ? r.pts[pid] : null;
  return (
    <div className={'pcard' + (shake ? ' shake' : '') + (q.risk ? ' risk' : '')} ref={cardRef}>
      {header}
      <RoundProgress s={s} compact />
      <QMeta q={q} />
      <h2 className="qtitle">{q.prompt}</h2>
      {q.risk && s.phase === 'question' && !iAnswered && (
        <button type="button" className={'riskbtn' + (risk ? ' on' : '')} aria-pressed={risk} onClick={() => setRisk(!risk)}>
          <span>🎲</span><span><b>{risk ? 'Going double!' : 'Go double or nothing?'}</b><small>{risk ? `×2 points if right, −${RISK_LOSS} if wrong. Tap to play safe.` : 'Tap before you answer. Right = ×2, wrong = −' + RISK_LOSS}</small></span>
        </button>
      )}
      <QBody q={q} picked={picked} reveal={r} disabled={iAnswered || s.phase !== 'question' || !me.team} onPick={s.phase === 'question' ? (i) => { setPicked(i); submit(i); } : null} />
      {s.phase === 'question' && <Countdown remain={remain} secs={q.secs} mult={q.mult} />}
      {s.phase === 'question' && iAnswered && <p className="locked">Locked in{q.risk && (s.risked || {})[pid] ? ' (double or nothing!)' : ''}! Waiting for the others…</p>}
      {s.phase === 'question' && !me.team && <p className="small">You'll play from the next question once you're in a team.</p>}
      {r && (
        <div className={'pres ' + (gotIt ? 'ok' : 'no')}>
          <b className="big">{gotIt ? `+${myPts} points!` : myPts < 0 ? `${myPts} points` : iAnswered ? 'Not this time' : 'Too slow!'}</b>
          {gotIt && d && <p className="calc">100 + {d.speed} speed{d.mult > 1 ? ` · ×${d.mult} round` : ''}{d.sm > 1 ? ` · ×${d.sm} streak` : ''}{d.risk ? ' · ×2 double!' : ''}</p>}
          {!gotIt && d && d.risk && <p className="calc">Double or nothing didn't pay off this time.</p>}
          {gotIt && d && d.streak >= 2 && <p className="streak">🔥 {d.streak} in a row!{d.streak === 2 ? ' One more for ×1.5' : d.streak === 4 ? ' One more for ×2' : ''}</p>}
          <p>Answer: <b>{r.show}</b></p>
          <p className="react">{r.react}</p>
          {r.bonus && r.bonus[me.team] && <p className={'bonus t' + me.team}>+{r.bonus[me.team]} team spirit bonus!</p>}
        </div>
      )}
      {r && <Fact text={r.why} credit={r.credit} />}
      <Scoreboard s={s} />
      {s.phase === 'question' && <Answered s={s} />}
      {r && <Leaderboard s={s} limit={5} me={pid} />}
    </div>
  );
}

/* ---------- organiser setup ---------- */
function HostSetup({ onOpen, demo }) {
  const saved = store.get('mct-setup', null);
  const key = demo ? PLAYED_KEY + '-demo' : PLAYED_KEY;
  const [ver, setVer] = useState(0);
  const bank = useMemo(() => getBank(), [ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const [diffs, setDiffs] = useState(saved?.diffs?.length ? saved.diffs : ALL_DIFFS);
  const played = useMemo(() => playHistory.get(key), [key, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => freshStats(bank, played, diffs), [bank, played, diffs]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showFetch, setShowFetch] = useState(false);
  const [title, setTitle] = useState(saved?.title || APP);
  const [teams, setTeams] = useState(saved?.teams?.length >= 2 ? saved.teams.map((t) => t.name) : [FUN_NAMES[0], FUN_NAMES[1]]);
  const [roster, setRoster] = useState(saved?.roster || DEFAULT_ROSTER.map((name) => ({ name, team: null })));
  const [newName, setNewName] = useState('');
  const [maxPlayers, setMax] = useState(saved?.maxPlayers || 16);
  const [teamMode, setMode] = useState(saved?.teamMode || 'choose');
  const [plan, setPlan] = useState(() => { const p = { ...DEFAULT_PLAN }; if (saved?.plan) for (const t of THEMES) if (saved.plan[t.id] != null) p[t.id] = saved.plan[t.id]; return p; });
  const [autoNext, setAuto] = useState(saved?.autoNext || false);
  const total = THEMES.reduce((n, t) => n + (plan[t.id] || 0), 0);
  const preview = useMemo(() => buildGame(bank, plan, played, diffs), [bank, plan, played, diffs]);
  const ids = TEAM_IDS.slice(0, teams.length);
  const setTeamFor = (i, t) => setRoster((r) => r.map((x, k) => (k === i ? { ...x, team: t } : x)));
  const add = () => { const n = newName.trim(); if (!n || roster.find((r) => r.name.toLowerCase() === n.toLowerCase())) return; setRoster([...roster, { name: n, team: null }]); setNewName(''); };
  const open = () => {
    const tlist = teams.map((n, i) => ({ id: TEAM_IDS[i], name: n.trim() || 'Team ' + TEAM_IDS[i] }));
    const cfg = { title: title.trim() || APP, teams: tlist, roster: roster.map((r) => ({ ...r, team: r.team && ids.includes(r.team) ? r.team : null })), maxPlayers: Math.max(2, Number(maxPlayers) || 2), teamMode, plan, autoNext, diffs };
    store.set('mct-setup', cfg); onOpen(cfg);
  };
  const randomNames = () => { const pool = FUN_NAMES.slice().sort(() => Math.random() - 0.5); setTeams(teams.map((_, i) => pool[i])); };
  return (
    <div className="setup">
      <h2>Set up the game</h2>
      <section><label className="lbl" htmlFor="gt">Game title</label><input id="gt" className="in" value={title} onChange={(e) => setTitle(e.target.value)} /></section>
      <section>
        <div className="lblrow"><span className="lbl">Teams ({teams.length})</span><button type="button" className="link" onClick={randomNames}>Random funny names</button></div>
        <div className="teamins">{teams.map((n, i) => (
          <div key={i} className={'teamin t' + TEAM_IDS[i]}><span className="tdot" aria-hidden="true" /><input className="in" aria-label={`Team ${TEAM_IDS[i]} name`} value={n} onChange={(e) => setTeams(teams.map((x, k) => (k === i ? e.target.value : x)))} />
            {teams.length > 2 && <button type="button" className="ib" aria-label={`Remove team ${n}`} onClick={() => setTeams(teams.filter((_, k) => k !== i))}>✕</button>}</div>
        ))}</div>
        {teams.length < TEAM_IDS.length && <button type="button" className="b sm" onClick={() => setTeams([...teams, FUN_NAMES.find((x) => !teams.includes(x)) || 'Team ' + TEAM_IDS[teams.length]])}>+ Add a team</button>}
      </section>
      <section>
        <span className="lbl">Difficulty</span>
        <DiffPicker value={diffs} onChange={setDiffs} />
        <p className="small">Only questions of the chosen difficulty are used. Pick all three for a mixed game.</p>
      </section>
      <section>
        <div className="lblrow"><span className="lbl">Rounds ({total} questions)</span><span className="small">Up to {MAX_PER_ROUND} per round</span></div>
        <div className="themes">{THEMES.map((t) => {
          const sh = preview.short.find((x) => x.id === t.id);
          return (
            <div key={t.id} className={'th' + (plan[t.id] ? ' on' : '') + (sh ? ' short' : '')}>
              <span className="ti" aria-hidden="true">{t.icon}</span>
              <div className="thx"><b>{t.name}</b><small><span className="kind">{t.kind}</span> · {t.blurb} · {t.secs}s{t.risk ? '' : ''} · {stats.by[t.id].fresh} unplayed{sh ? ` · only ${sh.got} available` : ''}</small></div>
              <select className="in sm" aria-label={`Questions in ${t.name}`} value={plan[t.id] || 0} onChange={(e) => setPlan({ ...plan, [t.id]: Number(e.target.value) })}>{Array.from({ length: MAX_PER_ROUND + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select>
            </div>
          );
        })}</div>
        <div className="bankinfo" data-testid="bankinfo">
          <span>🧠 <b>{stats.fresh}</b> unplayed questions left of <b>{stats.total}</b>{diffs.length < 3 ? ` (${diffs.map(diffName).join(' + ')})` : ''}{bank.onlineCount ? ` · ${bank.onlineCount} fetched online` : ''}</span>
          <span className="bankbtns">
            <button type="button" className="link" onClick={() => setShowFetch(!showFetch)} aria-expanded={showFetch}>Fetch New Questions Online</button>
            {confirmReset ? <span><button type="button" className="b sm red" onClick={() => { playHistory.reset(key); setVer(ver + 1); setConfirmReset(false); }}>Yes, reset history</button> <button type="button" className="b sm" onClick={() => setConfirmReset(false)}>Cancel</button></span>
              : <button type="button" className="link" onClick={() => setConfirmReset(true)} disabled={played.size === 0}>Reset history</button>}
          </span>
        </div>
        {showFetch && <FetchPanel initialDiffs={diffs} onAdded={() => setVer((v) => v + 1)} />}
        <p className="small">No question is ever repeated, in this game or later ones{demo ? ' (the demo keeps its own history)' : ''}. When unplayed questions run out, fetch new ones online or reset the history. Nothing resets by itself.</p>
        {preview.short.length > 0 && <p className="warn">This plan needs {total} questions but only {preview.qs.length} unplayed ones match. Short rounds: {preview.short.map((x) => `${x.name} (${x.got}/${x.want})`).join(', ')}.</p>}
        <label className="sw"><input type="checkbox" checked={autoNext} onChange={(e) => setAuto(e.target.checked)} /> Move to the next question automatically</label>
      </section>
      <section>
        <div className="lblrow"><span className="lbl">Players ({roster.length})</span><span><button type="button" className="link" onClick={() => setRoster(DEFAULT_ROSTER.map((name) => ({ name, team: null })))}>Reset to my team</button> · <button type="button" className="link" onClick={() => setRoster([])}>Clear (anyone can join)</button></span></div>
        <p className="small">Only these names can join. For each person, choose a team or leave it as "Any". You can add more people during the game too.</p>
        <ul className="rlist">{roster.map((r, i) => (
          <li key={r.name}><span className="pn">{r.name}</span>
            <span className="seg" role="group" aria-label={`Team for ${r.name}`}>{[[null, 'Any'], ...ids.map((id) => [id, id])].map(([v, l]) => <button key={l} type="button" className={(r.team === v ? 'on ' : '') + (v ? 't' + v : '')} onClick={() => setTeamFor(i, v)} title={v ? teams[ids.indexOf(v)] : 'Any team'}>{l}</button>)}</span>
            <button type="button" className="ib" aria-label={`Remove ${r.name}`} onClick={() => setRoster(roster.filter((_, k) => k !== i))}>✕</button></li>
        ))}</ul>
        {!roster.length && <p className="small">Empty list: anyone with the link can join with any name.</p>}
        <form className="joinrow" onSubmit={(e) => { e.preventDefault(); add(); }}><input className="in" placeholder="Add a player" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Add a player" /><button className="b" disabled={!newName.trim()}>Add</button></form>
      </section>
      <section className="two">
        <div><label className="lbl" htmlFor="mx">Max players</label><input id="mx" className="in" type="number" min="2" max="60" value={maxPlayers} onChange={(e) => setMax(e.target.value)} /></div>
        <div><span className="lbl">Teams are picked by</span>
          <select className="in" value={teamMode} onChange={(e) => setMode(e.target.value)} aria-label="How teams are picked"><option value="choose">Players (balanced)</option><option value="auto">Automatic balance</option><option value="host">Me, the organiser</option></select></div>
      </section>
      <button className="b big go full" disabled={!total || !preview.qs.length} onClick={open}>{demo ? 'Start the demo lobby' : 'Open the lobby'} ▶</button>
      {total > 0 && !preview.qs.length && <p className="err">No unplayed questions match. Fetch new questions online, choose more difficulties, or reset the history.</p>}
    </div>
  );
}

/* ---------- real hosting ---------- */
function useEngineState(engine) {
  const [s, setS] = useState(null);
  useEffect(() => { if (!engine) { setS(null); return undefined; } return engine.onChange((x) => setS({ ...x })); }, [engine]);
  return engine ? s : null;
}
const makeHooks = (key) => ({ getBank: () => getBank(), getPlayed: () => playHistory.get(key), markPlayed: (id) => playHistory.add(id, key), key });
function useFresh(key, s) {
  const [v, setV] = useState(0);
  const st = useMemo(() => freshStats(getBank(), playHistory.get(key), s && s.diffs), [key, v, s && s.i, s && s.phase, s && s.queue && s.queue.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return [`${st.fresh} unplayed of ${st.total}`, () => setV((x) => x + 1)];
}
function RealHost({ onExit }) {
  const [unlocked, setUnlocked] = useState(false); const [pw, setPw] = useState(''); const [err, setErr] = useState('');
  const [engine, setEngine] = useState(null); const [status, setStatus] = useState(null);
  const hooks = useMemo(() => makeHooks(PLAYED_KEY), []);
  const rec = store.get('mct-host', null);
  const fresh = rec && rec.snap && rec.snap.s && rec.snap.s.v === 3 && rec.cfg && rec.cfg.plan && Date.now() - (rec.savedAt || 0) < 8 * 3600 * 1000 ? rec : null;
  const s = useEngineState(engine);
  const [freshTxt, bump] = useFresh(PLAYED_KEY, s);
  const login = async (e) => { e.preventDefault(); if ((await sha256hex(pw.trim())) === __PW_HASH__) setUnlocked(true); else { setErr('Wrong organiser password.'); setPw(''); } };
  const launch = (cfg, saved) => {
    const room = saved ? saved.cfg.room : newRoomCode();
    const net = new MultiNet(room).start(setStatus);
    const full = { ...cfg, room };
    full.save = (snap) => store.set('mct-host', { cfg: { ...full, save: undefined }, snap, savedAt: Date.now() });
    const eng = new HostEngine(net, full, saved ? saved.snap : null, hooks);
    if (/[?&]debug=1/.test(location.search)) window.__tmEngine = eng;
    setEngine(eng);
  };
  const close = () => { engine.destroy(true); engine.net.close(true); store.set('mct-host', null); setEngine(null); onExit(); };
  if (!unlocked) return (
    <form className="pcard login" onSubmit={login}>
      <p className="kick">{APP}</p>
      <h2>Organiser login</h2>
      <label className="lbl" htmlFor="opw">Organiser password</label>
      <input id="opw" className="in" type="password" value={pw} autoFocus autoComplete="current-password" onChange={(e) => { setPw(e.target.value); setErr(''); }} />
      <button className="b big go full" disabled={!pw}>Unlock</button>
      {err && <p className="err" role="alert">{err}</p>}
      <button type="button" className="link" onClick={onExit}>Back</button>
    </form>
  );
  if (!engine) return (
    <>
      {fresh && <div className="resume"><p>Your room <b>{fresh.cfg.room}</b> is still open ({Object.keys(fresh.snap.s.players).length} players).</p><button className="b go" onClick={() => launch(fresh.cfg, fresh)}>Resume it</button><button className="b" onClick={() => { store.set('mct-host', null); location.reload(); }}>Start fresh</button></div>}
      <HostSetup onOpen={(cfg) => launch(cfg, null)} />
    </>
  );
  if (!s) return <div className="pcard center"><h2>Opening the room…</h2></div>;
  // the join link follows wherever the game is hosted (so renaming the repo never breaks it); file:// falls back to the public URL
  const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : __PUBLIC_URL__.replace(/#.*$/, '');
  const link = base + '#join-' + s.room;
  return <HostScreen engine={engine} s={s} link={link} status={status} onClose={close} fresh={freshTxt} onBank={bump} />;
}

/* ---------- demo with bots ---------- */
function startBots(bus, room, engine, names) {
  const timers = []; const bots = names.map((name, k) => ({ name, pid: 'bot' + k, net: new LocalNet(bus, room), skill: 0.45 + Math.random() * 0.4 }));
  bots.forEach((b, k) => {
    const send = (m) => b.net.pub('a', { ...m, pid: b.pid, id: b.pid + Math.random().toString(36).slice(2) });
    timers.push(setTimeout(() => { const ts = engine.s.teams; send({ t: 'join', name: b.name, team: ts[k % ts.length].id }); }, 900 + k * 1100 + Math.random() * 600));
    timers.push(setInterval(() => send({ t: 'hb' }), 5000));
    let lastQ = -1;
    b.net.sub('s', (s) => {
      if (!s || s.phase !== 'question' || !s.q || s.q.i === lastQ) return;
      lastQ = s.q.i; const q = engine.qs[s.q.i]; if (!q) return;
      const delay = 1500 + Math.random() * (s.q.secs * 1000 * 0.6), n = q.pub.options.length;
      timers.push(setTimeout(() => { const right = Math.random() < b.skill; send({ t: 'ans', i: s.q.i, a: right ? q.ans.index : (q.ans.index + 1 + Math.floor(Math.random() * (n - 1))) % n, risk: q.risk && Math.random() < 0.5 }); }, delay));
    });
  });
  return () => timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
}
function Demo({ onExit }) {
  const [cfg, setCfg] = useState(null); const [tab, setTab] = useState('host');
  const bus = useMemo(() => new LocalBus(), []);
  const room = 'DEMO26';
  const hooks = useMemo(() => makeHooks(PLAYED_KEY + '-demo'), []);
  const engine = useMemo(() => (cfg ? new HostEngine(new LocalNet(bus, room), { ...cfg, room }, null, hooks) : null), [cfg, bus, hooks]);
  const s = useEngineState(engine);
  const [freshTxt, bump] = useFresh(hooks.key, s);
  const playerNet = useMemo(() => new LocalNet(bus, room), [bus]);
  useEffect(() => {
    if (!engine) return undefined;
    if (/[?&]debug=1/.test(location.search)) window.__tmEngine = engine;
    const names = cfg.roster.length ? cfg.roster.map((r) => r.name).filter((n) => n !== 'Kondapalakala Praveen').slice(0, 9) : ['Asha', 'Ravi', 'Meera', 'Arjun', 'Kabir', 'Zoya', 'Neel', 'Tara'];
    const stop = startBots(bus, room, engine, names);
    return () => { stop(); engine.destroy(); };
  }, [engine, bus, cfg]);
  if (!cfg) return (<><div className="demonote"><span><b>Demo mode:</b> you are the organiser, and 9 simulated teammates (bots) will join and play. Nothing is sent anywhere.</span><button className="link" onClick={onExit}>Exit demo</button></div><HostSetup demo onOpen={setCfg} /></>);
  return (
    <div className="demo">
      <div className="demonote"><span><b>Demo:</b> bots are playing with you. Left: your organiser screen. Right: a player's phone (join as yourself to play along).</span><button className="link" onClick={onExit}>Exit demo</button></div>
      <div className="dtabs" role="tablist"><button role="tab" aria-selected={tab === 'host'} onClick={() => setTab('host')}>Organiser screen</button><button role="tab" aria-selected={tab === 'player'} onClick={() => setTab('player')}>Player's phone</button></div>
      <div className={'dgrid show-' + tab}>
        <div className="dhost">{s && <HostScreen engine={engine} s={s} link="(demo)" demo fresh={freshTxt} onBank={bump} />}</div>
        <div className="dphone"><div className="phone"><PlayerScreen net={playerNet} pid="viewer" demo suggest="Kondapalakala Praveen" /></div></div>
      </div>
    </div>
  );
}

/* ---------- landing + routing ---------- */
function Landing({ go }) {
  const [code, setCode] = useState('');
  return (
    <div className="landing">
      <div className="hero">
        <p className="kick">Live team quiz for the office</p>
        <h1>M&amp;C <span>Trivia</span></h1>
        <p className="lede">Teams battle live from their own phones through funny and brain-building rounds, with a timer, streak bonuses and a final Double-or-Nothing round.</p>
        <ul className="roundchips" aria-label="Round types">{THEMES.map((t) => <li key={t.id}><span aria-hidden="true">{t.icon}</span>{t.short}</li>)}</ul>
      </div>
      <div className="cards">
        <form className="card" onSubmit={(e) => { e.preventDefault(); if (code.trim()) go('join', code.trim().toUpperCase()); }}>
          <h3>Join a game</h3><p className="small">Got a room code from your organiser?</p>
          <input className="in code" placeholder="CODE" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} aria-label="Room code" disabled={__PREVIEW__} />
          <button className="b go full" disabled={!code.trim() || __PREVIEW__}>Join</button>
        </form>
        <div className="card"><h3>Host a game</h3><p className="small">Organiser: choose teams, rounds and difficulty, then run the show.</p><button className="b full" disabled={__PREVIEW__} onClick={() => go('host')}>Organiser login</button></div>
        <div className="card hot"><h3>Try the demo</h3><p className="small">See it in action with 9 bot players. No setup needed.</p><button className="b go full" onClick={() => go('demo')}>Play demo ▶</button></div>
      </div>
      {__PREVIEW__ && <p className="note">This is a preview. Live multiplayer (Join and Host) works on the GitHub Pages site. The demo works here.</p>}
    </div>
  );
}
function JoinRoom({ room, onExit }) {
  const [status, setStatus] = useState(null);
  const net = useMemo(() => new MultiNet(room).start(setStatus), [room]);
  useEffect(() => () => net.close(false), [net]);
  return <><PlayerScreen net={net} pid={myPid()} status={status} /><p className="center"><button className="link" onClick={onExit}>Leave</button></p></>;
}
const VIEW_TITLE = { home: APP, join: APP + ' · Play', host: APP + ' · Organiser', demo: APP + ' · Demo' };
function App() {
  const parse = () => { const m = location.hash.match(/^#join-([A-Z0-9]{6})$/i); return m ? { v: 'join', room: m[1].toUpperCase() } : { v: 'home' }; };
  const [route, setRoute] = useState(parse);
  useEffect(() => { const on = () => setRoute(parse()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  useEffect(() => { document.title = VIEW_TITLE[route.v] || APP; }, [route.v]);
  const go = (v, room) => { if (v === 'join') { location.hash = 'join-' + room; return; } setRoute({ v }); };
  const home = () => { if (location.hash) window.history.replaceState(null, '', location.pathname + location.search); setRoute({ v: 'home' }); };
  return (
    <>
      <header className="top">
        <button className="brand" onClick={home} aria-label={`${APP} home`}><span className="logo" aria-hidden="true">M&amp;C</span><span>M&amp;C <b>Trivia</b></span></button>
        <span className="where">{route.v === 'host' ? 'Organiser' : route.v === 'demo' ? 'Demo' : route.v === 'join' ? 'Room ' + route.room : ''}</span>
      </header>
      <main className={route.v === 'demo' || route.v === 'host' ? 'wide' : ''}>
        {route.v === 'home' && <Landing go={go} />}
        {route.v === 'join' && !__PREVIEW__ && <JoinRoom room={route.room} onExit={home} />}
        {route.v === 'host' && !__PREVIEW__ && <RealHost onExit={home} />}
        {route.v === 'demo' && <Demo onExit={home} />}
      </main>
      <footer className="foot">Developed by Praveen😉</footer>
      <canvas ref={(c) => { fx.canvas = c; }} className="confetti" aria-hidden="true" />
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
