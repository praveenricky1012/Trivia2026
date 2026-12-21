// Ludo and Snakes & Ladders: online multiplayer on the same always-live sync as the quiz.
// Every device replays the same event log; dice rolls come from a shared seed, so nobody can pick their number,
// and an idle player's turn is skipped automatically after a timeout.
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { LiveRoom } from './live.js';
import { openNet, newRoomCode } from './net.js';
import { store, myPid, first, confetti, emojiBurst, pickOne, Conn } from './ui.jsx';
import { GAME_TYPES, LINES, LUDO_COLORS, SAFE, FINISH, abs, ludoMoves, ludo, SNAKES, LADDERS, snakes, autoSkip } from './boards.js';

/* ================= shared UI ================= */
function Dice({ value, rolling, onRoll, disabled, color }) {
  const [spin, setSpin] = useState(0);
  useEffect(() => { if (rolling) setSpin((x) => x + 1); }, [rolling]);
  const faces = { 1: 'rotateX(0deg) rotateY(0deg)', 2: 'rotateX(-90deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 5: 'rotateX(90deg)', 6: 'rotateY(180deg)' };
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const face = (n) => <div className={'face f' + n} key={n}>{Array.from({ length: 9 }, (_, i) => <i key={i} className={pips[n].includes(i + 1) ? 'pip' : ''} />)}</div>;
  return (
    <button type="button" className={'dice' + (disabled ? '' : ' live')} onClick={onRoll} disabled={disabled} aria-label={value ? `Dice shows ${value}. Roll` : 'Roll the dice'} style={{ '--dc': color || '#ffc83d' }}>
      <div className="cube" key={spin} style={{ '--end': faces[value || 1] }}>{[1, 2, 3, 4, 5, 6].map(face)}</div>
    </button>
  );
}
function useAnimated(target, stepMs = 140) {   // walk a token one cell at a time towards its new position
  const [shown, setShown] = useState(target); const ref = useRef(target);
  useEffect(() => {
    if (target === ref.current) return undefined;
    const t = setInterval(() => {
      const c = ref.current; if (c === target) { clearInterval(t); return; }
      const nx = Math.abs(target - c) > 12 || target < c ? target : c + 1;   // slides (snakes, captures) jump
      ref.current = nx; setShown(nx);
    }, stepMs);
    return () => clearInterval(t);
  }, [target, stepMs]);
  return shown;
}
function useBoard(game, code) {
  const [status, setStatus] = useState(null);
  const pid = useMemo(() => myPid(), []);
  const live = useMemo(() => {
    const net = openNet(code, { topics: ['g', 'x', 'a'] }).start(setStatus);
    const room = new LiveRoom({ net, room: code, pid, role: 'player', reducer: game === 'ludo' ? ludo : snakes, playerTypes: GAME_TYPES, autoAct: autoSkip }).start();
    return { net, room };
  }, [game, code, pid]);
  useEffect(() => () => { live.room.stop(); live.net.close(false); }, [live]);
  const [, setV] = useState(0);
  useEffect(() => { const off = live.room.onChange(() => setV((x) => x + 1)); const t = setInterval(() => setV((x) => x + 1), 300); return () => { off(); clearInterval(t); }; }, [live]);
  return { room: live.room, view: live.room.view(), status, pid };
}

/* ================= Ludo board ================= */
const PATH = [[6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0]];
const HOME_COL = { red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]] };
const BASE = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] };
const CENTER = { red: [7, 6.3], green: [6.3, 7], yellow: [7, 7.7], blue: [7.7, 7] };
function cellOf(color, p, k) {
  if (p === -1) { const [r, c] = BASE[color]; return [r + 1.5 + (k >> 1) * 2.5, c + 1.5 + (k & 1) * 2.5]; }
  if (p === FINISH) return CENTER[color];
  if (p > 50) return HOME_COL[color][p - 51];
  return PATH[abs(color, p)];
}
function LudoToken({ color, p, k, movable, onClick, stack }) {
  const shown = useAnimated(p);
  const [r, c] = cellOf(color, shown, k); const hex = LUDO_COLORS.find((x) => x.id === color).hex;
  const off = stack ? (stack.i - (stack.n - 1) / 2) * 0.22 : 0;
  return (
    <g className={'tok' + (movable ? ' movable' : '')} style={{ transform: `translate(${c + 0.5 + off}px, ${r + 0.5 - off * 0.4}px)` }} onClick={movable ? onClick : undefined} role={movable ? 'button' : undefined} aria-label={movable ? `Move ${color} token ${k + 1}` : undefined} tabIndex={movable ? 0 : undefined}
      onKeyDown={movable ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') onClick(); } : undefined}>
      <ellipse cx="0" cy="0.3" rx="0.36" ry="0.12" fill="rgba(0,0,0,.35)" />
      <circle cx="0" cy="0" r="0.36" fill={hex} stroke="#0a0f24" strokeWidth="0.06" />
      <circle cx="-0.1" cy="-0.12" r="0.12" fill="rgba(255,255,255,.55)" />
      {movable && <circle className="halo" cx="0" cy="0" r="0.48" fill="none" stroke="#fff" strokeWidth="0.06" />}
    </g>
  );
}
function LudoBoard({ S, me, onMove }) {
  const myColor = (S.players.find((p) => p.pid === me) || {}).color;
  const movable = S.phase === 'move' && S.current && S.current.pid === me ? ludoMoves(S, myColor, S.roll) : [];
  const stacks = {};
  for (const [color, toks] of Object.entries(S.tokens)) toks.forEach((p, k) => { if (p >= 0) { const key = cellOf(color, p, k).join(','); (stacks[key] = stacks[key] || []).push(color + k); } });
  const cells = [];
  PATH.forEach(([r, c], i) => {
    const startOf = LUDO_COLORS.find((x) => x.start === i); const star = SAFE.has(i) && !startOf;
    cells.push(<rect key={'p' + i} x={c} y={r} width="1" height="1" className="cell" fill={startOf ? startOf.hex : '#f4f6ff'} />);
    if (star) cells.push(<text key={'s' + i} x={c + 0.5} y={r + 0.72} textAnchor="middle" fontSize="0.62" fill="#8b93b8">★</text>);
  });
  for (const col of LUDO_COLORS) HOME_COL[col.id].forEach(([r, c], i) => cells.push(<rect key={col.id + 'h' + i} x={c} y={r} width="1" height="1" className="cell" fill={col.hex} opacity="0.85" />));
  return (
    <svg className="ludo" viewBox="0 0 15 15" role="img" aria-label="Ludo board">
      <rect x="0" y="0" width="15" height="15" rx="0.4" fill="#0e1530" />
      {LUDO_COLORS.map((col) => { const [r, c] = BASE[col.id]; return (
        <g key={col.id}><rect x={c + 0.15} y={r + 0.15} width="5.7" height="5.7" rx="0.5" fill={col.hex} />
          <rect x={c + 0.9} y={r + 0.9} width="4.2" height="4.2" rx="0.4" fill="#f4f6ff" />
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={c + 2 + (k & 1) * 2.5} cy={r + 2 + (k >> 1) * 2.5} r="0.55" fill={col.hex} opacity="0.35" />)}
          {S.seats[col.id] && <text x={c + 3} y={r + 3.15} textAnchor="middle" fontSize="0.55" fontWeight="700" fill="#0a0f24">{first((S.players.find((p) => p.pid === S.seats[col.id]) || {}).name || '')}</text>}</g>); })}
      {cells}
      <polygon points="6,6 9,6 7.5,7.5" fill={LUDO_COLORS[1].hex} /><polygon points="9,6 9,9 7.5,7.5" fill={LUDO_COLORS[2].hex} />
      <polygon points="9,9 6,9 7.5,7.5" fill={LUDO_COLORS[3].hex} /><polygon points="6,9 6,6 7.5,7.5" fill={LUDO_COLORS[0].hex} />
      {Object.entries(S.tokens).map(([color, toks]) => toks.map((p, k) => {
        const key = p >= 0 ? cellOf(color, p, k).join(',') : null; const st = key && stacks[key].length > 1 ? { i: stacks[key].indexOf(color + k), n: stacks[key].length } : null;
        return <LudoToken key={color + k} color={color} p={p} k={k} stack={st} movable={color === myColor && movable.includes(k)} onClick={() => onMove(k)} />;
      }))}
    </svg>
  );
}

/* ================= Snakes & Ladders board ================= */
const cellXY = (n) => { const i = n - 1, row = Math.floor(i / 10), col = row % 2 === 0 ? i % 10 : 9 - (i % 10); return [col + 0.5, 9 - row + 0.5]; };
function SnakeToken({ p, pos, k, n, num }) {
  const shown = useAnimated(pos, 120);
  const [x, y] = shown === 0 ? [-0.7, 9.5 - k * 0.5] : cellXY(shown); const off = n > 1 ? (k - (n - 1) / 2) * 0.18 : 0;
  return (
    <g className="tok" style={{ transform: `translate(${x + off}px, ${y - off * 0.3}px)` }}>
      <ellipse cx="0" cy="0.25" rx="0.28" ry="0.1" fill="rgba(0,0,0,.35)" />
      <circle cx="0" cy="0" r="0.28" fill={p.color} stroke="#0a0f24" strokeWidth="0.05" />
      <text x="0" y="0.1" textAnchor="middle" fontSize="0.26" fontWeight="800" fill="#0a0f24">{num}</text>
    </g>
  );
}
function SnakesBoard({ S }) {
  const cells = [];
  for (let n = 1; n <= 100; n++) { const [x, y] = cellXY(n); const dark = (Math.floor(x) + Math.floor(y)) % 2 === 0;
    cells.push(<g key={n}><rect x={x - 0.5} y={y - 0.5} width="1" height="1" fill={dark ? '#1b2759' : '#24336f'} /><text x={x - 0.42} y={y - 0.22} fontSize="0.24" fill="#a9b2d6">{n}</text></g>); }
  const ladder = (a, b, i) => { const [x1, y1] = cellXY(a), [x2, y2] = cellXY(b); const dx = y2 - y1, dy = -(x2 - x1), L = Math.hypot(dx, dy) || 1, ox = (dx / L) * 0.16, oy = (dy / L) * 0.16;
    const rungs = []; const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) * 2.2));
    for (let s = 1; s < steps; s++) { const t = s / steps; rungs.push(<line key={s} x1={x1 + (x2 - x1) * t - ox} y1={y1 + (y2 - y1) * t - oy} x2={x1 + (x2 - x1) * t + ox} y2={y1 + (y2 - y1) * t + oy} stroke="#d9a441" strokeWidth="0.06" />); }
    return <g key={'l' + i} className="ladder"><line x1={x1 - ox} y1={y1 - oy} x2={x2 - ox} y2={y2 - oy} stroke="#f2c14e" strokeWidth="0.08" strokeLinecap="round" /><line x1={x1 + ox} y1={y1 + oy} x2={x2 + ox} y2={y2 + oy} stroke="#f2c14e" strokeWidth="0.08" strokeLinecap="round" />{rungs}</g>; };
  const snake = (a, b, i) => { const [x1, y1] = cellXY(a), [x2, y2] = cellXY(b); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, nx = -(y2 - y1) * 0.25, ny = (x2 - x1) * 0.25;
    const d = `M${x1},${y1} Q${mx + nx},${my + ny} ${mx},${my} T${x2},${y2}`; const col = ['#34d399', '#ff6fa8', '#b69cff', '#ff8a5b', '#3ad1ff'][i % 5];
    return <g key={'s' + i} className="snake"><path d={d} fill="none" stroke={col} strokeWidth="0.22" strokeLinecap="round" opacity="0.92" /><path d={d} fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="0.06" strokeDasharray="0.12 0.18" /><circle cx={x1} cy={y1} r="0.2" fill={col} /><circle cx={x1 - 0.06} cy={y1 - 0.05} r="0.04" fill="#0a0f24" /><circle cx={x1 + 0.07} cy={y1 - 0.05} r="0.04" fill="#0a0f24" /></g>; };
  const byPos = {}; for (const p of S.players) { const v = S.pos[p.pid] || 0; (byPos[v] = byPos[v] || []).push(p.pid); }
  return (
    <svg className="snakes" viewBox="-1.2 -0.2 11.4 10.4" role="img" aria-label="Snakes and ladders board">
      <rect x="-0.05" y="-0.05" width="10.1" height="10.1" rx="0.25" fill="#0e1530" />
      {cells}
      {Object.entries(LADDERS).map(([a, b], i) => ladder(Number(a), b, i))}
      {Object.entries(SNAKES).map(([a, b], i) => snake(Number(a), b, i))}
      <text x={cellXY(100)[0]} y={cellXY(100)[1] + 0.12} textAnchor="middle" fontSize="0.42">🏆</text>
      {S.players.map((p, i) => { const v = S.pos[p.pid] || 0; return <SnakeToken key={p.pid} p={p} num={i + 1} pos={v} k={byPos[v].indexOf(p.pid)} n={byPos[v].length} />; })}
    </svg>
  );
}

/* ================= rooms ================= */
export function GamesHub({ game, go, onExit }) {
  const [name, setName] = useState(store.get('tm-name', '') || '');
  const [code, setCode] = useState('');
  const title = game === 'ludo' ? 'Ludo' : 'Snakes & Ladders';
  const create = () => { store.set('tm-name', name.trim()); store.set('mct-board-create', { code: newRoomCode(), game }); const c = store.get('mct-board-create').code; go('board', `${game}-${c}`); };
  return (
    <div className="pcard gamehub">
      <p className="kick">Games</p>
      <h2>{game === 'ludo' ? '🎲' : '🐍'} {title}</h2>
      <p className="small">{game === 'ludo' ? '2 to 4 players. Roll a 6 to leave base, capture rivals, get all 4 tokens home first.' : '2 to 6 players. Climb the ladders, dodge the snakes. Land exactly on 100 to win.'}</p>
      <label className="lbl" htmlFor="gn">Your name</label>
      <input id="gn" className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="e.g. Praveen" />
      <button className="b big go full" disabled={!name.trim()} onClick={create}>Create a new {title} room</button>
      <form className="joinrow" onSubmit={(e) => { e.preventDefault(); if (code.length === 6 && name.trim()) { store.set('tm-name', name.trim()); go('board', `${game}-${code}`); } }}>
        <input className="in code" placeholder="CODE" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} aria-label="Room code to join" />
        <button className="b" disabled={code.length !== 6 || !name.trim()}>Join room</button>
      </form>
      <button className="link" onClick={onExit}>Back</button>
    </div>
  );
}
export function BoardRoom({ game, code, onExit }) {
  const { room, view: S, status, pid } = useBoard(game, code);
  const [copied, setCopied] = useState(false);
  const boardRef = useRef(null);
  const name = store.get('tm-name', '') || 'Player';
  const created = useRef(false);
  useEffect(() => {   // the creator publishes the game; everyone else waits for it
    const c = store.get('mct-board-create', null);
    if (c && c.code === code && c.game === game && !created.current) {
      created.current = true; store.set('mct-board-create', null);
      room.publishScript({ type: game, gid: 'b' + Date.now().toString(36), v: 1, room: code, seed: Math.random().toString(36).slice(2) + Date.now(), createdAt: Date.now() });
    }
  }, [room, code, game]);
  const joined = S && S.players.some((p) => p.pid === pid);
  useEffect(() => { if (S && S.phase === 'lobby' && !joined && name) room.act('join', { name }); }, [S && S.gid]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastN = S && S.last ? S.last.at : 0;
  useEffect(() => {
    if (!S || !S.last) return;
    const ev = S.events[0]; if (!ev) return;
    if (ev.kind === 'win') { confetti(boardRef.current, 240); emojiBurst(['🏆', '🥳', '👑', '🎉'], boardRef.current); }
    else if (ev.kind === 'capture' || ev.kind === 'ladder' || ev.kind === 'six') emojiBurst(ev.kind === 'capture' ? ['😈', '💥', '👋'] : ev.kind === 'ladder' ? ['🪜', '🚀', '✨'] : ['🎲', '6️⃣', '🔥'], boardRef.current);
    else if (ev.kind === 'snake') emojiBurst(['🐍', '😱', '💨'], boardRef.current);
  }, [lastN]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!S) return <div className="pcard center"><p className="kick">{game === 'ludo' ? 'Ludo' : 'Snakes & Ladders'} · Room {code}</p><h2>Finding the game 🔍</h2><Conn st={status} /><p className="small">If you created this room, it opens in a moment. Otherwise check the code with your friends.</p><button className="link" onClick={onExit}>Back</button></div>;
  const link = (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : '') + `#${game}-${code}`;
  const myTurn = S.current && S.current.pid === pid;
  const me = S.players.find((p) => p.pid === pid);
  const color = game === 'ludo' ? (me && LUDO_COLORS.find((c) => c.id === me.color) || {}).hex : me && me.color;
  const left = S.deadline ? Math.max(0, Math.ceil((S.deadline - room.now()) / 1000)) : null;
  const rolling = S.last && room.now() - S.last.at < 700;
  const winner = S.winner && S.players.find((p) => p.pid === S.winner);
  return (
    <div className="board-room">
      <div className="hbar"><div className="hid"><b className="htitle">{game === 'ludo' ? '🎲 Ludo' : '🐍 Snakes & Ladders'}</b> <span className="pillcode">Room {code}</span> <Conn st={status} /></div>
        <div className="hctl"><button className="b sm" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ } }}>{copied ? 'Link copied!' : 'Copy invite link'}</button><button className="b sm" onClick={onExit}>Leave</button></div></div>
      <div className="gamegrid">
        <div className="boardwrap" ref={boardRef}>
          {game === 'ludo' ? <LudoBoard S={S} me={pid} onMove={(k) => room.act('move', { token: k })} /> : <SnakesBoard S={S} />}
        </div>
        <div className="side">
          {S.phase === 'lobby' && (
            <div className="panel">
              <h3>Players ({S.players.length}/{game === 'ludo' ? 4 : 6})</h3>
              <ul className="gplayers">{S.players.map((p, k) => <li key={p.pid}><span className="gdot" style={{ background: game === 'ludo' ? LUDO_COLORS.find((c) => c.id === ['red', 'green', 'yellow', 'blue'][k]).hex : p.color }} />{p.name}{p.pid === pid ? ' (you)' : ''}</li>)}</ul>
              {!joined && <button className="b go full" onClick={() => room.act('join', { name })}>Join as {name}</button>}
              <p className="small">Share the invite link or code <b className="code">{code}</b>. Anyone in the room can start once 2 players are in.</p>
              <button className="b big go full" disabled={S.players.length < 2 || !joined} onClick={() => room.act('start')}>Start the game ▶</button>
            </div>
          )}
          {S.phase !== 'lobby' && (
            <div className="panel turnpanel">
              {winner ? <h3 className="winline">🏆 {winner.name} wins! {pickOne(LINES.win, S.gid)}</h3> : (
                <h3>{myTurn ? <>Your turn! {S.phase === 'move' ? 'Tap a glowing token' : 'Roll the dice'} 👇</> : <>{first(S.current.name)}'s turn…</>}</h3>
              )}
              {!winner && <div className="dicerow"><Dice value={S.last ? S.last.roll : null} rolling={rolling ? S.last.at : 0} color={color} disabled={!myTurn || S.phase !== 'roll'} onRoll={() => room.act('roll')} />
                <div><p className="small">{S.last ? `${first((S.players.find((p) => p.pid === S.last.pid) || {}).name || '')} rolled ${S.last.roll}` : 'No rolls yet'}</p>{left != null && <p className={'turnclock' + (left <= 8 ? ' hurry' : '')}>⏱️ {left}s left</p>}</div></div>}
              <ul className="gplayers">{S.players.map((p) => <li key={p.pid} className={S.current && S.current.pid === p.pid ? 'now' : ''}><span className="gdot" style={{ background: game === 'ludo' ? LUDO_COLORS.find((c) => c.id === p.color).hex : p.color }}>{game === 'ludo' ? '' : S.players.indexOf(p) + 1}</span>{p.name}{p.pid === pid ? ' (you)' : ''}
                <b>{game === 'ludo' ? `${(S.tokens[p.color] || []).filter((x) => x === FINISH).length}/4 🏠` : `#${S.pos[p.pid] || 0}`}</b></li>)}</ul>
              <div className="emotes" role="group" aria-label="Send a reaction">{['😂', '😱', '🔥', '👏', '😈', '🙏'].map((e) => <button key={e} type="button" onClick={() => room.act('emote', { emoji: e })} aria-label={'Send ' + e}>{e}</button>)}</div>
            </div>
          )}
          <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul>
        </div>
      </div>
    </div>
  );
}
