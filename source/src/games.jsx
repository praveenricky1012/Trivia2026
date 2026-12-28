// Ludo and Snakes & Ladders: online multiplayer on the same always-live sync as the quiz.
// Every device replays the same event log; dice rolls come from a shared seed, so nobody can pick their number,
// and an idle player's turn is skipped automatically after a timeout.
import React, { useState, useEffect, useRef } from 'react';
import { compute } from './core.js';
import { store, first, confetti, emojiBurst, pickOne, Conn, FullscreenButton, useMusic, KickButton, ManagePlayers, InviteBox, ReadyToggle, ReadyMark, poolList, forcedOf, CornerCode } from './ui.jsx';
import { RunItBack, useRunItBack } from './rematch.jsx';
import { CrowdPanel } from './crowdui.jsx';
import { CommsDock, useComms } from './commsui.jsx';
import { LiveGames } from './boardui.jsx';
import { AvatarPicker, AvatarFace, savedAvatar } from './avatar.jsx';
import { sfx } from './sfx.js';
import { cleanAvatar } from './boards.js';
import { GAME_TYPES, LINES, LUDO_COLORS, LUDO_HEX, LUDO_MAX, SAFE, FINISH, abs, absCell, isSafe, ludoMoves, ludo, SNAKES, LADDERS, snakes, autoSkip, dash, DASH_TYPES, devil, DEVIL_TYPES, tank, TANK_TYPES, turbo, TURBO_TYPES } from './boards.js';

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
function TokenFace({ avatar, r, id }) {   // the player's avatar inside a token (SVG units)
  const a = cleanAvatar(avatar); if (!a) return null;
  if (a.startsWith('e:')) return <text x="0" y={r * 0.38} textAnchor="middle" fontSize={r * 1.15}>{a.slice(2)}</text>;
  return <g><clipPath id={id}><circle cx="0" cy="0" r={r} /></clipPath><image href={a} x={-r} y={-r} width={r * 2} height={r * 2} clipPath={`url(#${id})`} preserveAspectRatio="xMidYMid slice" /></g>;
}
function LudoToken({ color, p, k, movable, onClick, stack, avatar }) {
  const shown = useAnimated(p);
  const [r, c] = cellOf(color, shown, k); const hex = LUDO_COLORS.find((x) => x.id === color).hex;
  const off = stack ? (stack.i - (stack.n - 1) / 2) * 0.22 : 0;
  return (
    <g className={'tok' + (movable ? ' movable' : '')} style={{ transform: `translate(${c + 0.5 + off}px, ${r + 0.5 - off * 0.4}px)` }} onClick={movable ? onClick : undefined} role={movable ? 'button' : undefined} aria-label={movable ? `Move ${color} token ${k + 1}` : undefined} tabIndex={movable ? 0 : undefined}
      onKeyDown={movable ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') onClick(); } : undefined}>
      <ellipse cx="0" cy="0.36" rx="0.42" ry="0.13" fill="rgba(0,0,0,.35)" />
      <circle cx="0" cy="0" r="0.46" fill={hex} stroke="#0a0f24" strokeWidth="0.06" />
      {avatar ? <TokenFace avatar={avatar} r={0.34} id={`lt-${color}${k}`} /> : <circle cx="-0.12" cy="-0.14" r="0.14" fill="rgba(255,255,255,.55)" />}
      {movable && <circle className="halo" cx="0" cy="0" r="0.56" fill="none" stroke="#fff" strokeWidth="0.07" />}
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
        return <LudoToken key={color + k} color={color} p={p} k={k} stack={st} avatar={(S.players.find((x) => x.color === color) || {}).avatar} movable={color === myColor && movable.includes(k)} onClick={() => onMove(k)} />;
      }))}
    </svg>
  );
}

/* ================= Ludo: 6-player board ================= */
// Six arms (3 squares wide, 6 long) around a hexagon. Every square is a rotated copy of one arm's layout:
// local x = -1 | 0 | +1 across the arm, row 0..5 from the centre outwards. Bases sit in the gaps between arms.
const H6 = { arms: 6, apo: 1.5 / Math.tan(Math.PI / 6), C: 10 };       // C: board centre in SVG units
const armAngle = (k) => -Math.PI / 2 + (k * Math.PI * 2) / 6 - Math.PI / 2;  // arm 0 (red) points left, then clockwise
const armXY = (k, x, row) => { const a = armAngle(k), r = H6.apo + row + 0.5, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux; return [H6.C + ux * r + vx * x, H6.C + uy * r + vy * x]; };
// the shared track, square by square (13 per arm): inbound side of arm k (rows 4..0), outbound side of arm k+1
// (rows 0..5), the tip of arm k+1, then its inbound row 5 – so each colour starts on its own arm's inbound side
function ring6() {
  const out = [];
  for (let k = 0; k < 6; k++) {
    for (let row = 4; row >= 0; row--) out.push([k, 1, row]);
    const n = (k + 1) % 6; for (let row = 0; row <= 5; row++) out.push([n, -1, row]); out.push([n, 0, 5]); out.push([n, 1, 5]);
  }
  return out;
}
const RING6 = ring6();
function cell6(S, color, p, k) {
  const arm = S.armColors.indexOf(color);
  if (p === -1) { const a = armAngle(arm) + Math.PI / 6, r = H6.apo + 4.1, cx = H6.C + Math.cos(a) * r, cy = H6.C + Math.sin(a) * r; return [cx + ((k & 1) - 0.5) * 1.15, cy + ((k >> 1) - 0.5) * 1.15]; }
  if (p === S.finish) { const a = armAngle(arm), r = 0.9; return [H6.C + Math.cos(a) * r, H6.C + Math.sin(a) * r]; }
  if (p > S.lastMain) { const row = 4 - (p - S.lastMain - 1); return armXY(arm, 0, row); }   // home column runs inwards
  const [ak, x, row] = RING6[absCell(S, color, p)]; return armXY(ak, x, row);
}
function Ludo6Token({ S, color, p, k, movable, onClick, stack, avatar }) {
  const shown = useAnimated(p);
  const [x, y] = cell6(S, color, shown, k), off = stack ? (stack.i - (stack.n - 1) / 2) * 0.22 : 0;
  return (
    <g className={'tok' + (movable ? ' movable' : '')} style={{ transform: `translate(${x + off}px, ${y - off * 0.4}px)` }} onClick={movable ? onClick : undefined} role={movable ? 'button' : undefined} aria-label={movable ? `Move ${color} token ${k + 1}` : undefined} tabIndex={movable ? 0 : undefined}
      onKeyDown={movable ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') onClick(); } : undefined}>
      <ellipse cx="0" cy="0.34" rx="0.4" ry="0.12" fill="rgba(0,0,0,.35)" />
      <circle cx="0" cy="0" r="0.42" fill={LUDO_HEX[color]} stroke="#0a0f24" strokeWidth="0.06" />
      {avatar ? <TokenFace avatar={avatar} r={0.31} id={`l6-${color}${k}`} /> : <circle cx="-0.11" cy="-0.13" r="0.13" fill="rgba(255,255,255,.55)" />}
      {movable && <circle className="halo" cx="0" cy="0" r="0.52" fill="none" stroke="#fff" strokeWidth="0.07" />}
    </g>
  );
}
function LudoBoard6({ S, me, onMove }) {
  const myColor = (S.players.find((p) => p.pid === me) || {}).color;
  const movable = S.phase === 'move' && S.current && S.current.pid === me ? ludoMoves(S, myColor, S.roll) : [];
  const rot = (k) => (armAngle(k) * 180) / Math.PI + 90;
  const sq = (k, x, row, fill, key, extra) => { const [cx, cy] = armXY(k, x, row); return <rect key={key} x={cx - 0.5} y={cy - 0.5} width="1" height="1" className="cell" fill={fill} transform={`rotate(${rot(k)} ${cx} ${cy})`} {...extra} />; };
  const cells = [];
  RING6.forEach(([k, x, row], i) => {
    const owner = i % 13 === 0 ? S.armColors[i / 13] : null;
    cells.push(sq(k, x, row, owner ? LUDO_HEX[owner] : '#f4f6ff', 'r' + i));
    if (isSafe(i) && !owner) { const [cx, cy] = armXY(k, x, row); cells.push(<text key={'s' + i} x={cx} y={cy + 0.22} textAnchor="middle" fontSize="0.6" fill="#8b93b8">★</text>); }
  });
  S.armColors.forEach((c, k) => { for (let row = 0; row < 5; row++) cells.push(sq(k, 0, row, LUDO_HEX[c], c + 'h' + row, { opacity: 0.85 })); });
  const hex = Array.from({ length: 6 }, (_, i) => { const a = armAngle(i) + Math.PI / 6, r = H6.apo / Math.cos(Math.PI / 6); return `${H6.C + Math.cos(a) * r},${H6.C + Math.sin(a) * r}`; }).join(' ');
  const stacks = {};
  for (const [color, toks] of Object.entries(S.tokens)) toks.forEach((p, k) => { if (p >= 0) { const key = cell6(S, color, p, k).map((v) => v.toFixed(2)).join(','); (stacks[key] = stacks[key] || []).push(color + k); } });
  return (
    <svg className="ludo ludo6" viewBox="0 0 20 20" role="img" aria-label="Six-player Ludo board">
      <circle cx={H6.C} cy={H6.C} r="9.9" fill="#0e1530" />
      {S.armColors.map((c, k) => { const a = armAngle(k) + Math.PI / 6, r = H6.apo + 4.1, cx = H6.C + Math.cos(a) * r, cy = H6.C + Math.sin(a) * r;
        return <g key={c}><circle cx={cx} cy={cy} r="1.75" fill={LUDO_HEX[c]} opacity={S.seats[c] ? 1 : 0.3} /><circle cx={cx} cy={cy} r="1.35" fill="#f4f6ff" opacity={S.seats[c] ? 1 : 0.4} />
          </g>; })}
      {cells}
      {S.armColors.map((c, k) => { const who = S.players.find((p) => p.color === c); if (!who) return null; const a = armAngle(k) + Math.PI / 6, r = H6.apo + 6.35, x = H6.C + Math.cos(a) * r, y = H6.C + Math.sin(a) * r + 0.2;
        return <text key={c + 'nm'} x={x} y={y} textAnchor="middle" fontSize="0.6" fontWeight="800" fill="#e8ecff" stroke="#0e1530" strokeWidth="0.12" paintOrder="stroke">{first(who.name)}</text>; })}
      <polygon points={hex} fill="#1b2759" stroke="#0a0f24" strokeWidth="0.05" />
      {S.armColors.map((c, k) => { const a = armAngle(k), r = 1.6; return <circle key={c + 'hm'} cx={H6.C + Math.cos(a) * r * 0.62} cy={H6.C + Math.sin(a) * r * 0.62} r="0.62" fill={LUDO_HEX[c]} opacity="0.9" />; })}
      {Object.entries(S.tokens).map(([color, toks]) => toks.map((p, k) => {
        const key = p >= 0 ? cell6(S, color, p, k).map((v) => v.toFixed(2)).join(',') : null; const st = key && stacks[key].length > 1 ? { i: stacks[key].indexOf(color + k), n: stacks[key].length } : null;
        return <Ludo6Token key={color + k} S={S} color={color} p={p} k={k} stack={st} avatar={(S.players.find((x) => x.color === color) || {}).avatar} movable={color === myColor && movable.includes(k)} onClick={() => onMove(k)} />;
      }))}
    </svg>
  );
}

/* ================= Snakes & Ladders board ================= */
const cellXY = (n) => { const i = n - 1, row = Math.floor(i / 10), col = row % 2 === 0 ? i % 10 : 9 - (i % 10); return [col + 0.5, 9 - row + 0.5]; };
function SnakeToken({ p, pos, k, n, num }) {
  const shown = useAnimated(pos, 120);
  const [x, y] = shown === 0 ? [-0.7, 9.4 - k * 0.75] : cellXY(shown); const off = n > 1 ? (k - (n - 1) / 2) * 0.24 : 0;
  return (
    <g className="tok" style={{ transform: `translate(${x + off}px, ${y - off * 0.3}px)` }}>
      <ellipse cx="0" cy="0.34" rx="0.36" ry="0.11" fill="rgba(0,0,0,.35)" />
      <circle cx="0" cy="0" r="0.4" fill={p.color} stroke="#0a0f24" strokeWidth="0.05" />
      {p.avatar ? <TokenFace avatar={p.avatar} r={0.3} id={'st-' + p.pid} /> : <text x="0" y="0.13" textAnchor="middle" fontSize="0.36" fontWeight="800" fill="#0a0f24">{num}</text>}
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
// One reducer for any room: players join with just a code and the room's script says which game it is.
export const anyReducer = (sc, log, now) => (sc.type === 'ludo' ? ludo(sc, log, now) : sc.type === 'snakes' ? snakes(sc, log, now) : sc.type === 'dash' ? dash(sc, log, now) : sc.type === 'devil' ? devil(sc, log, now) : sc.type === 'tank' ? tank(sc, log, now) : sc.type === 'turbo' ? turbo(sc, log, now) : compute(sc, log, now));
export const ALL_PLAYER_TYPES = [...new Set(['join', 'team', 'ans', 'fin', 'ready', 'pair', 'pairOk', 'pairNo', ...GAME_TYPES, ...TANK_TYPES, ...TURBO_TYPES])];
export { autoSkip, GAME_TYPES, DASH_TYPES, DEVIL_TYPES, TANK_TYPES, TURBO_TYPES };
export const boardScript = (game, code, extra = {}) => ({ ...extra, type: game, gid: 'b' + Date.now().toString(36), v: 1, room: code, seed: [...crypto.getRandomValues(new Uint32Array(4))].map((x) => x.toString(36)).join(''), createdAt: Date.now() });
function useTick(room, ms = 300) {
  const [, setV] = useState(0);
  useEffect(() => { const off = room.onChange(() => setV((x) => x + 1)); const t = setInterval(() => setV((x) => x + 1), ms); return () => { off(); clearInterval(t); }; }, [room, ms]);
}
// host: the organiser's screen (start, invite); otherwise a player's screen
export function BoardView({ room, pid, host, status, link, onExit, onClose, onPost, watchStart }) {
  const [watching, setWatching] = useState(!!watchStart);
  useTick(room);
  useMusic('board');
  const S = room.view(); const game = S && S.game;
  const seated = S && S.players ? S.players.length : 0, seen = useRef(seated);
  useEffect(() => { if (host && seated > seen.current) sfx('ui', 'dingdong'); seen.current = seated; }, [seated]); // eslint-disable-line react-hooks/exhaustive-deps
  const comms = useComms(room.net, pid);
  const [name, setName] = useState(store.get('tm-name', '') || '');
  const [avatar, setAvatar] = useState(savedAvatar);
  const boardRef = useRef(null), roomRef = useRef(null), keyAct = useRef(null);
  useEffect(() => {   // keyboard: Space / Enter / R rolls, 1-4 moves a Ludo token (tapping works as before)
    const on = (e) => { if (/INPUT|TEXTAREA|SELECT|BUTTON/.test((e.target && e.target.tagName) || '') || e.ctrlKey || e.metaKey || e.altKey || !keyAct.current) return; const k = e.key.toLowerCase(); if (keyAct.current(k)) e.preventDefault(); };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, []);
  const lastN = S && S.last ? S.last.at : 0;
  useEffect(() => {
    if (!S || !S.last) return;
    // sounds: dice, then one tick per square moved
    const L = S.last, steps = L.to != null && L.from != null ? Math.min(12, Math.abs(L.to - L.from) || 0) : 0;
    if (game === 'snakes' || L.token == null) sfx(game, 'dice');
    const moveSteps = game === 'snakes' ? Math.min(steps, L.roll || 0) : L.token != null ? Math.min(6, L.from === -1 ? 1 : L.roll) : 0;
    for (let i = 0; i < moveSteps; i++) setTimeout(() => sfx(game, 'step'), (game === 'snakes' ? 450 : 0) + i * 140);
    const ev = S.events[0]; if (!ev) return;
    const later = (fn) => setTimeout(fn, (game === 'snakes' ? 450 : 0) + moveSteps * 140);
    if (ev.kind === 'capture') later(() => sfx(game, 'capture')); else if (ev.kind === 'home') later(() => sfx(game, 'home')); else if (ev.kind === 'six') sfx(game, 'six');
    else if (ev.kind === 'snake') later(() => sfx(game, 'snake')); else if (ev.kind === 'ladder') later(() => sfx(game, 'ladder'));
    else if (ev.kind === 'win') later(() => sfx(game, S.winner === pid ? 'win' : 'lose'));
    if (ev.kind === 'win') { confetti(boardRef.current, 240); emojiBurst(['🏆', '🥳', '👑', '🎉'], boardRef.current); }
    else if (ev.kind === 'capture' || ev.kind === 'ladder' || ev.kind === 'six') emojiBurst(ev.kind === 'capture' ? ['😈', '💥', '👋'] : ev.kind === 'ladder' ? ['🪜', '🚀', '✨'] : ['🎲', '6️⃣', '🔥'], boardRef.current);
    else if (ev.kind === 'snake') emojiBurst(['🐍', '😱', '💨'], boardRef.current);
  }, [lastN]); // eslint-disable-line react-hooks/exhaustive-deps
  useRunItBack(room, S, pid);
  if (!S) return null;
  if (!host && (S.kicked || []).includes(pid)) return <Removed onExit={onExit} />;
  const code = S.room, title = game === 'ludo' ? '🎲 Ludo' : '🐍 Snakes & Ladders';
  const joined = S.players.some((p) => p.pid === pid);
  const myTurn = S.current && S.current.pid === pid;
  const me = S.players.find((p) => p.pid === pid);
  const color = game === 'ludo' ? me && LUDO_HEX[me.color] : me && me.color;
  const left = S.deadline ? Math.max(0, Math.ceil((S.deadline - room.now()) / 1000)) : null;
  const rolling = S.last && room.now() - S.last.at < 700;
  const winner = S.winner && S.players.find((p) => p.pid === S.winner);
  const max = game === 'ludo' ? LUDO_MAX : 6;
  const hexOf = (p, k) => (game === 'ludo' ? LUDO_HEX[p.color || ['red', 'green', 'yellow', 'blue', 'purple', 'orange'][k]] : p.color);
  const asked = (S.waiting || {})[pid], spectating = !!(S.spect || {})[pid];
  const watcher = !joined && !host && (watching || spectating || S.phase !== 'lobby');
  const join = () => { store.set('tm-name', name.trim()); sfx('ui', 'pop'); room.act('join', { name: name.trim(), avatar }); };
  const canMove = game === 'ludo' && myTurn && S.phase === 'move' ? ludoMoves(S, me.color, S.roll) : [];
  keyAct.current = (k) => {
    if (!myTurn) return false;
    if ((k === ' ' || k === 'enter' || k === 'r') && S.phase === 'roll') { room.act('roll'); return true; }
    if ('1234'.includes(k) && canMove.includes(Number(k) - 1)) { room.act('move', { token: Number(k) - 1 }); return true; }
    if ((k === ' ' || k === 'enter') && canMove.length === 1) { room.act('move', { token: canMove[0] }); return true; }
    return false;
  };
  return (
    <div className="board-room" ref={roomRef}>
      <div className="hbar"><div className="hid"><b className="htitle">{title}</b> <span className="pillcode">Room {code}</span> <Conn st={status} />{host && <span className="hostpill">Organiser</span>}</div>
        <div className="hctl">
          <FullscreenButton target={roomRef} />
          {host && <ManagePlayers players={S.players.map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, online: room.online(p.pid) }))} watching={poolList(S.spect)} waiting={poolList(S.waiting)} kicked={S.kicked} kickedNames={S.kickedNames} vmuted={S.vmuted} muteAll={S.muteAll} act={(t, d) => room.hostEvent(t, d)}
            admitNote={game === 'ludo' && S.phase !== 'lobby' ? `Ludo seats left: ${S.armColors.filter((c) => !S.seats[c]).length} of ${S.arms}` : null} />}
          {!host && joined && S.phase !== 'over' && <button className="b sm" onClick={() => room.act('spec')} title="Stop playing and watch">👁️ Spectate</button>}
          {host && onClose ? <button className="b sm" onClick={onClose}>Close room</button> : <button className="b sm" onClick={onExit}>Leave</button>}
        </div></div>
      <div className="gamegrid">
        <div className="boardwrap" ref={boardRef}>
          {watcher && <div className="watchbar"><span>👁️ Spectating</span>{asked ? <small>Asked to join · waiting for the organiser</small> : S.phase === 'lobby' && !spectating ? <button type="button" className="b sm go" onClick={() => setWatching(false)}>Join instead</button> : (S.spect || {})[pid] && (S.spect || {})[pid].byHost ? <small>The organiser made you a spectator</small> : S.phase !== 'over' && <button type="button" className="b sm go" onClick={() => { const nm = name.trim() || 'Player'; store.set('tm-name', nm); room.act('join', { name: nm, avatar }); }}>✋ Ask to join</button>}</div>}
          {game === 'ludo' && S.arms === 6 ? <LudoBoard6 S={S} me={pid} onMove={(k) => room.act('move', { token: k })} /> : game === 'ludo' ? <LudoBoard S={S} me={pid} onMove={(k) => room.act('move', { token: k })} /> : <SnakesBoard S={S} />}
        </div>
        <div className="side">
          {host && S.phase !== 'lobby' && <CornerCode code={code} />}
      {S.phase === 'lobby' && (
            <div className="panel">
              <h3>Players ({S.players.length}/{max})</h3>
              <ul className="gplayers">{S.players.map((p, k) => <li key={p.pid}><AvatarFace avatar={p.avatar} name={p.name} size={30} ring={hexOf(p, k)} /><span className="pnm">{p.name}{p.pid === pid ? ' (you)' : ''}</span><ReadyMark on={!!(S.ready || {})[p.pid]} />{host && <KickButton name={p.name} onKick={() => room.hostEvent('kick', { target: p.pid })} />}</li>)}{!S.players.length && <li className="small">Nobody yet…</li>}</ul>
              {joined && <ReadyToggle on={!!(S.ready || {})[pid]} onChange={(v) => room.act('ready', { on: v })} />}
              {!joined && !watching && !spectating && S.players.length < max && (<>
                <form className="joinrow" onSubmit={(e) => { e.preventDefault(); if (name.trim()) join(); }}>
                  <input className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
                  <button className={'b' + (host ? '' : ' go')} disabled={!name.trim()}>{host ? 'Play too' : 'Join'}</button>
                </form>
                {name.trim() && <AvatarPicker value={avatar} onChange={setAvatar} name={name} />}
                {!host && <button type="button" className="b sm watchbtn" onClick={() => setWatching(true)}>👁️ Just watch</button>}
              </>)}
              {game === 'ludo' && <p className="small">{S.players.length > 4 ? '5 or 6 players: the game uses the 6-player board.' : 'Up to 6 players. With 5 or 6, the game uses a 6-player board.'}</p>}
              {host ? (<>
                <InviteBox link={link} code={code} onPost={onPost} players={(S.players || []).map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, team: p.team }))} />
                <button className="b big go full" disabled={S.players.length < 2} onClick={() => room.hostEvent('start')}>Start the game ▶</button>
                {S.players.length < 2 && <p className="small">Needs at least 2 players.</p>}
              </>) : <p className="small">{joined ? 'You\'re in! 🎉 Waiting for the organiser to start…' : 'Enter your name to join.'}</p>}
            </div>
          )}
          {S.phase !== 'lobby' && (
            <div className="panel turnpanel">
              {winner ? <h3 className="winline">🏆 {winner.name} wins! {pickOne(LINES.win, S.gid)}</h3> : (
                <h3>{myTurn ? <>Your turn! {S.phase === 'move' ? 'Tap a glowing token' : 'Roll the dice'} 👇</> : <>{S.current ? `${first(S.current.name)}'s turn…` : 'Game over'}</>}</h3>
              )}
              {!winner && <div className="dicerow"><Dice value={S.last ? S.last.roll : null} rolling={rolling ? S.last.at : 0} color={color} disabled={!myTurn || S.phase !== 'roll'} onRoll={() => room.act('roll')} />
                <div><p className="small">{S.last ? `${first((S.players.find((p) => p.pid === S.last.pid) || {}).name || '')} rolled ${S.last.roll}` : 'No rolls yet'}</p>{myTurn && <p className="small keyhint">⌨️ <kbd>Space</kbd> rolls{game === 'ludo' ? <>, <kbd>1</kbd>–<kbd>4</kbd> moves a token</> : ''} · 📱 tap</p>}{left != null && <p className={'turnclock' + (left <= 8 ? ' hurry' : '')}>⏱️ {left}s left</p>}</div></div>}
              <ul className="gplayers">{S.players.slice().sort((a, b) => (S.points[b.pid] || 0) - (S.points[a.pid] || 0)).map((p, k) => <li key={p.pid} className={S.current && S.current.pid === p.pid ? 'now' : ''}><AvatarFace avatar={p.avatar} name={p.name} size={30} ring={hexOf(p, k)} /><span className="pnm">{p.name}{p.pid === pid ? ' (you)' : ''}<small>{game === 'ludo' ? `${(S.tokens[p.color] || []).filter((x) => x === (S.finish || FINISH)).length}/4 home` : `square ${S.pos[p.pid] || 0}`}</small></span>
                <b className="pts">{S.points[p.pid] || 0} pts</b></li>)}</ul>
              {joined && <div className="emotes" role="group" aria-label="Send a reaction">{['😂', '😱', '🔥', '👏', '😈', '🙏'].map((e) => <button key={e} type="button" onClick={() => room.act('emote', { emoji: e })} aria-label={'Send ' + e}>{e}</button>)}</div>}
            </div>
          )}
          {S.phase === 'over' && (host ? <RunItBack room={room} /> : <><p className="small">If the organiser runs it back, you join the new game by yourself.</p><LiveGames except={S.room} /></>)}
          <CrowdPanel room={room} S={S} pid={pid} host={host} />
          <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul>
        </div>
      </div>
      {comms && (host || joined || watcher) && <CommsDock comms={comms} me={host && !joined ? { name: 'Organiser', host: true } : joined ? { name: me.name, avatar: me.avatar, host } : { name: (name.trim() || 'Spectator') + ' 👁️', avatar }} people={[...S.players, ...poolList(S.spect)]} kicked={S.kicked || []} forced={forcedOf(S, 'host-' + S.room)} />}
    </div>
  );
}
export function Removed({ onExit }) {
  return <div className="pcard center removed"><p className="big">🚪</p><h2>You were removed by the host</h2><p className="small">You can't rejoin this room unless the organiser lets you back in.</p>{onExit && <button className="b" onClick={onExit}>Back to start</button>}</div>;
}
