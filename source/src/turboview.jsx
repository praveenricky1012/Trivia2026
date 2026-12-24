// Turbo Drift Arena room: team lobby with car-class cards, the race (keyboard or touch), a live lap + sector board,
// results, spectating with camera-follow switching, and the organiser's controls.
import React, { useEffect, useRef, useState } from 'react';
import { TurboGame, TURBO_VIEW, CLASSES, ITEM_ICON, fmtLap } from './turbo.js';
import { TRACKS } from './turbomaps.js';
import { TANK_PER_TEAM } from './boards.js';
import { store, first, confetti, emojiBurst, Conn, SoundToggle, FullscreenButton, isFull, fullCanvasH, setFull, upgradeFull, KickButton, ManagePlayers, InviteBox, ReadyToggle, ReadyMark, poolList, forcedOf, CornerCode } from './ui.jsx';
import { RunItBack, useRunItBack } from './rematch.jsx';
import { CrowdPanel } from './crowdui.jsx';
import { CommsDock, useComms } from './commsui.jsx';
import { AvatarPicker, AvatarFace, savedAvatar } from './avatar.jsx';
import { LiveGames } from './boardui.jsx';
import { sfx, startMusic, stopMusic } from './sfx.js';
import { Removed } from './games.jsx';

const touchy = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function useTick(room, ms = 250) {
  const [, setV] = useState(0);
  useEffect(() => { const off = room.onChange(() => setV((x) => x + 1)); const t = setInterval(() => setV((x) => x + 1), ms); return () => { off(); clearInterval(t); }; }, [room, ms]);
}
function fit(canvas, gm) {
  const wrap = canvas && canvas.closest('.turbowrap'); if (!wrap) return;
  const fs = isFull(wrap), w = canvas.parentElement.clientWidth || wrap.clientWidth;
  const h = fs ? fullCanvasH(wrap, canvas) : Math.max(240, Math.min(w * 0.6, innerHeight * 0.74));
  // tall phone screens: keep at least 400 game pixels across so the track and the dashboard aren't blown up
  const vw = Math.min(TURBO_VIEW.maxW, Math.max(400, Math.round((w / h) * TURBO_VIEW.h))), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.style.width = w + 'px'; canvas.style.height = Math.round(h) + 'px'; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  if (gm) gm.resize(vw, canvas.width / vw);
}
// a top-down drawing of each car class for the selection cards (original designs)
export function CarArt({ cls, color = '#ff5c6c' }) {
  return (
    <svg viewBox="0 0 64 34" className="carart" aria-hidden="true">
      <rect x="10" y="2" width="10" height="5" rx="1.5" fill="#15171f" /><rect x="40" y="2" width="10" height="5" rx="1.5" fill="#15171f" />
      <rect x="10" y="27" width="10" height="5" rx="1.5" fill="#15171f" /><rect x="40" y="27" width="10" height="5" rx="1.5" fill="#15171f" />
      {cls === 'speed' && <path d="M60 17 Q55 5 40 5 L6 6 L5 28 L40 29 Q55 29 60 17Z" fill={color} />}
      {cls === 'drift' && <><rect x="5" y="4" width="52" height="26" rx="8" fill={color} /><rect x="1" y="3" width="6" height="28" rx="1.5" fill="#222" opacity=".7" /></>}
      {cls === 'ram' && <><rect x="5" y="3" width="48" height="28" rx="4" fill={color} /><rect x="52" y="2" width="8" height="30" rx="1.5" fill="#c9ced6" /></>}
      <rect x="6" y="15" width="46" height="4" fill="#fff" opacity=".85" /><rect x="32" y="9" width="13" height="16" rx="3" fill="#1d2a44" />
    </svg>
  );
}
const STAT_NAMES = ['Top speed', 'Drift', 'Ram power'];
function TouchPad({ game }) {
  const set = (patch) => { if (game.current) Object.assign(game.current.input, patch); };
  const ref = useRef(null), [knob, setKnob] = useState(0);
  const steer = (e) => { const r = ref.current.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2); x = Math.max(-1, Math.min(1, x)); setKnob(x); set({ steer: Math.sign(x) * Math.min(1, Math.abs(x) * 1.25) }); };
  const end = () => { setKnob(0); set({ steer: 0 }); };
  const hold = (key) => ({ onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set({ [key]: true }); }, onPointerUp: () => set({ [key]: false }), onPointerCancel: () => set({ [key]: false }), onContextMenu: (e) => e.preventDefault() });
  const tap = (key) => ({ onPointerDown: (e) => { e.preventDefault(); set({ [key]: true }); } });
  return (
    <div className="tankpad turbopad" aria-label="Car controls">
      <div ref={ref} className="steer" role="application" aria-label="Steering" onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); steer(e); }} onPointerMove={(e) => { if (e.buttons || e.pointerType !== 'mouse') steer(e); }} onPointerUp={end} onPointerCancel={end}>
        <span className="knob" style={{ transform: `translateX(${knob * 52}px)` }} /><small>◀ STEER ▶</small></div>
      <div className="turbobtns">
        <button type="button" className="tb rel" aria-label="Fire weapon" {...tap('fire')}>🎯</button>
        <button type="button" className="tb rel" aria-label="Ram" {...tap('ram')}>💥</button>
        <button type="button" className="tb spec" aria-label="Nitro" {...hold('nitro')}>🔥</button>
        <button type="button" className="tb brake" aria-label="Brake" {...hold('brk')}>BRAKE</button>
        <button type="button" className="tb fire drift" aria-label="Drift" {...hold('drift')}>DRIFT</button>
      </div>
    </div>
  );
}
function ActionBar({ game }) {
  const set = (patch) => { if (game.current) Object.assign(game.current.input, patch); };
  const hold = (key) => ({ onPointerDown: (e) => { e.preventDefault(); set({ [key]: true }); }, onPointerUp: () => set({ [key]: false }), onPointerLeave: () => set({ [key]: false }) });
  return (
    <div className="actionbar" aria-label="Car actions">
      <button type="button" className="b" {...hold('drift')}>Drift <kbd>Space</kbd></button>
      <button type="button" className="b" {...hold('nitro')}>🔥 Nitro <kbd>Shift</kbd></button>
      <button type="button" className="tb fire" onPointerDown={(e) => { e.preventDefault(); set({ fire: true }); }}>FIRE <kbd>F</kbd></button>
      <button type="button" className="b" onPointerDown={(e) => { e.preventDefault(); set({ ram: true }); }}>💥 Ram <kbd>E</kbd></button>
    </div>
  );
}
export function TurboHowTo() {
  return (
    <div className="howtotank">
      <div className="ctlcols">
        <div><h4>⌨️ Keyboard</h4><ul className="keys">
          <li><kbd>W</kbd> / <kbd>↑</kbd> · <b>Accelerate</b> &nbsp; <kbd>S</kbd> / <kbd>↓</kbd> · <b>Brake / reverse</b></li>
          <li><kbd>A</kbd> <kbd>D</kbd> / <kbd>←</kbd> <kbd>→</kbd> · <b>Steer</b></li>
          <li><kbd>Space</kbd> (hold while steering) · <b>Drift</b></li>
          <li><kbd>Shift</kbd> / <kbd>N</kbd> (hold) · <b>Nitro</b></li>
          <li><kbd>F</kbd> / <kbd>Enter</kbd> · <b>Fire weapon</b> &nbsp; <kbd>E</kbd> · <b>Ram dash</b> &nbsp; <kbd>M</kbd> · minimap</li>
          <li>Or click the buttons under the track</li></ul></div>
        <div><h4>📱 Phone / tablet</h4><ul className="keys">
          <li>The car accelerates by itself</li>
          <li>Slide the <b>STEER</b> bar left and right</li>
          <li><b>DRIFT</b> (hold) · <b>BRAKE</b> (hold) · 🔥 nitro (hold)</li>
          <li>🎯 fire weapon · 💥 ram dash</li>
          <li>Tip: tap ⛶ Full screen and turn your phone sideways</li></ul></div>
      </div>
      <h4>📜 Rules</h4>
      <ul className="howto">
        <li>👥 Teams of 2 (up to 4 teams). Pick a team and a car, or ask a teammate with 🤝.</li>
        <li>🏁 Finish the laps first. Places score for your team: 10, 8, 6, 5, 4, 3, 2, 1 (+2 per hit on a rival). Best team total wins.</li>
        <li>🌀 Drift through corners: the longer the slide, the bigger the <b>mini-turbo</b> when you let go, and it fills your nitro.</li>
        <li>🔵 Boost pads speed you up · 🟨 ramps launch you into the air · 🟫 dirt slows you · 🛢️ oil spins you · 🚧 roadblocks slide across the road.</li>
        <li>🎁 Weapon boxes: {ITEM_ICON.missile} homing missile at the car ahead · {ITEM_ICON.trap} shock trap behind you · {ITEM_ICON.shield} shield (blocks one hit) · {ITEM_ICON.nitro} nitro.</li>
        <li>💥 Ram dash: a burst of speed; cars you hit while dashing spin out. Rammers (Bulldog RX) spin less when hit.</li>
        <li>⏱️ Three sectors per lap: purple splits are your best. Finished? You watch the others live.</li>
      </ul>
    </div>
  );
}
const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function TurboView({ room, pid, host, status, link, onExit, onClose, onPost, watchStart }) {
  useTick(room);
  const S = room.view(); const comms = useComms(room.net, pid);
  const [name, setName] = useState(store.get('tm-name', '') || ''), [avatar, setAvatar] = useState(savedAvatar), [cls, setCls] = useState(store.get('mct-car', 'speed'));
  const [lobbyWatch, setLobbyWatch] = useState(!!watchStart), [watchPid, setWatchPid] = useState(null), [pairTo, setPairTo] = useState(''), [pad, setPad] = useState(touchy), [help, setHelp] = useState(false), [follow, setFollow] = useState(true);
  const canvasRef = useRef(null), game = useRef(null), wrapRef = useRef(null), watchRef = useRef(null); watchRef.current = watchPid;
  const me = S && S.players.find((p) => p.pid === pid);
  const inRace = S && (S.phase === 'countdown' || S.phase === 'racing');
  const meKey = me ? me.team + me.cls : 'watch';
  const isMe = !!me;
  useEffect(() => {
    if (!inRace || !canvasRef.current) return undefined;
    const gm = new TurboGame(canvasRef.current, { room, pid, me: me ? { name: me.name, avatar: me.avatar, team: me.team, cls: me.cls } : null, track: S.track, view: () => room.view(), watch: () => watchRef.current, auto: pad });
    game.current = gm; if (/[?&]debug=1/.test(location.search)) window.__turbo = gm;
    const f = () => fit(canvasRef.current, gm); f(); addEventListener('resize', f); document.addEventListener('fullscreenchange', f);
    return () => { removeEventListener('resize', f); document.removeEventListener('fullscreenchange', f); gm.destroy(); game.current = null; };
  }, [inRace, meKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (game.current) game.current.o.auto = pad; }, [pad]);
  useEffect(() => { if (game.current && me) game.current.followOthers = game.current.me && game.current.me.finished ? follow : false; });
  // on a phone the arena fills the screen as the match starts (true full screen follows the first touch where allowed);
  // on a computer it scrolls into view
  useEffect(() => { const el = wrapRef.current; if (!inRace || !el) return; if (pad && me) setFull(el, true, { real: false }); else if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [inRace, isMe]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = S && S.phase === 'countdown' ? Math.max(1, Math.ceil((S.startAt - room.now()) / 1000)) : null;
  useEffect(() => { if (count != null) sfx('turbo', 'count'); }, [count]);
  const racing = S && S.phase === 'racing';
  useEffect(() => { if (racing) { sfx('turbo', 'go'); startMusic(150); } else stopMusic(); }, [racing]);
  useEffect(() => () => stopMusic(), []);
  useEffect(() => { if (S && S.phase === 'over') { confetti(null, 200); if (me && S.winner === me.team) emojiBurst(['🏆', '🏎️', '🎉', '👑'], null); } }, [S && S.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useRunItBack(room, S, pid);
  if (!S) return null;
  if (!host && (S.kicked || []).includes(pid)) return <Removed onExit={onExit} />;
  const track = TRACKS[S.track] || TRACKS[0];
  const teamOf = (id) => S.teams.find((t) => t.id === id) || S.teams[0];
  const join = (team) => { const nm = name.trim(); if (!nm) return; store.set('tm-name', nm); store.set('mct-car', cls); sfx('ui', 'pop'); room.act('join', { name: nm, avatar, team, cls }); };
  const spect = (S.spect || {})[pid], asked = (S.waiting || {})[pid];
  const incoming = Object.entries(S.pairs || {}).filter(([, to]) => to === pid).map(([from]) => S.players.find((p) => p.pid === from)).filter(Boolean);
  const mineAsk = (S.pairs || {})[pid];
  const left = S.deadline ? S.deadline - room.now() : null;
  const myCls = me ? me.cls : cls;
  const pickCls = (k) => { setCls(k); store.set('mct-car', k); if (me) room.act('car', { cls: k }); sfx('ui', 'click'); };
  const roster = (
    <div className="tteams">{S.teams.map((t) => { const mem = S.players.filter((p) => p.team === t.id); return (
      <div key={t.id} className="tteam" style={{ '--tc': t.color }}>
        <h4>{t.name} <small>{mem.length}/{TANK_PER_TEAM}</small>{S.phase !== 'lobby' && <b className="tk">{S.teamRank.find((x) => x.id === t.id) ? S.teamRank.find((x) => x.id === t.id).points : 0} pts</b>}</h4>
        <ul>{mem.map((p) => <li key={p.pid}><AvatarFace avatar={p.avatar} name={p.name} size={26} ring={t.color} /><span>{p.name}{p.pid === pid ? ' (you)' : ''} <small className="kd">{CLASSES[p.cls].icon}</small></span>
          {S.phase === 'lobby' ? <ReadyMark on={!!S.ready[p.pid]} /> : <small className="kd">{S.res[p.pid].laps.length}/{S.laps}</small>}
          {host && S.phase === 'lobby' && <KickButton name={p.name} onKick={() => room.hostEvent('kick', { target: p.pid })} />}</li>)}
          {mem.length < TANK_PER_TEAM && S.phase === 'lobby' && <li className="slot">{me ? (me.team !== t.id ? <button type="button" className="b sm" onClick={() => room.act('team', { team: t.id })}>Switch here</button> : <small>Open seat</small>) : !host && !lobbyWatch && !spect && <button type="button" className="b sm go" disabled={!name.trim()} onClick={() => join(t.id)}>Join {t.name}</button>}</li>}
        </ul></div>); })}</div>
  );
  const board = (
    <table className="laptable"><thead><tr><th>#</th><th>Driver</th><th>Lap</th><th>Last</th><th>Best</th><th>S1</th><th>S2</th><th>S3</th></tr></thead>
      <tbody>{S.rank.map((p, i) => { const r = S.res[p.pid], last = r.sectors[r.sectors.length - 1] || [], best = r.best; return (
        <tr key={p.pid} className={p.pid === pid ? 'me' : ''} style={{ '--tc': teamOf(p.team).color }}>
          <td>{r.finishedAt ? ['🥇', '🥈', '🥉'][i] || i + 1 : i + 1}</td><td><span className="dot" />{first(p.name)}</td><td>{r.finishedAt ? '🏁' : `${Math.min(S.laps, r.laps.length + 1)}/${S.laps}`}</td>
          <td>{fmtLap(r.laps[r.laps.length - 1])}</td><td className={S.fastest && S.fastest.pid === p.pid ? 'fl' : ''}>{fmtLap(best)}</td>
          {[0, 1, 2].map((k) => <td key={k} className="sec">{last[k] != null ? (last[k] / 1000).toFixed(1) : '–'}</td>)}</tr>); })}</tbody></table>
  );
  return (
    <div className="board-room tank-room turbo-room">
      <div className="hbar"><div className="hid"><b className="htitle">🏎️ Turbo Drift</b> <span className="pillcode">Room {S.room}</span> <Conn st={status} />{host && <span className="hostpill">Organiser</span>}</div>
        <div className="hctl">
          <SoundToggle music />
          {left != null && <span className={'turnclock' + (left <= 30000 ? ' hurry' : '')}>⏱️ {fmtLeft(left)} left</span>}
          {host && <ManagePlayers players={S.players.map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, online: room.online(p.pid), extra: teamOf(p.team).name }))} watching={poolList(S.spect)} waiting={poolList(S.waiting)} kicked={S.kicked} kickedNames={S.kickedNames} vmuted={S.vmuted} muteAll={S.muteAll} act={(t, d) => room.hostEvent(t, d)} admitNote={S.startAt ? 'Joins a team with a free seat and starts from the grid.' : null} />}
          {host && racing && <button className="b sm red" onClick={() => room.hostEvent('end')}>End race</button>}
          {!host && me && S.phase !== 'over' && !S.res[pid].finishedAt && <button className="b sm" onClick={() => room.act('spec')} title="Stop racing and watch">👁️ Spectate</button>}
          {host && onClose ? <button className="b sm" onClick={onClose}>Close room</button> : <button className="b sm" onClick={onExit}>Leave</button>}
        </div></div>
      <p className="gen"><span className="genpulse" aria-hidden="true" />{track.icon} <b>{track.name}</b> · {S.laps} laps · {S.limitMs / 60000} min · {S.teams.length} teams of {TANK_PER_TEAM}{S.weapons ? ' · 🎁 weapons' : ' · no weapons'}</p>
      <CrowdPanel room={room} S={S} pid={pid} host={host} />
      {host && S.phase !== 'lobby' && <CornerCode code={S.room} />}
      {S.phase === 'lobby' && (
        <div className="gamegrid">
          <div className="panel">
            <h3>Choose your car</h3>
            <div className="carcards">{Object.entries(CLASSES).map(([k, c]) => (
              <button key={k} type="button" className={'carcard' + (myCls === k ? ' on' : '')} aria-pressed={myCls === k} onClick={() => pickCls(k)}>
                <CarArt cls={k} color={me ? teamOf(me.team).color : '#ff5c6c'} /><b>{c.name}</b><small>{c.icon} {c.tag}</small>
                <span className="stats">{STAT_NAMES.map((s, i) => <span key={s}><i>{s}</i><em style={{ width: c.stats[i] * 20 + '%' }} /></span>)}</span>
              </button>))}</div>
            <h3>Pick your team</h3>
            {!me && !host && (lobbyWatch || spect ? <div className="watchbar"><span>👁️ Watching</span>{spect && spect.byHost ? <small>The organiser made you a spectator</small> : <button type="button" className="b sm go" onClick={() => setLobbyWatch(false)}>Join instead</button>}</div> : (<>
              <div className="joinrow"><input className="in" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" /><button className="b go" disabled={!name.trim()} onClick={() => join(null)}>Join any team</button></div>
              {name.trim() && <AvatarPicker value={avatar} onChange={setAvatar} name={name} />}
              <button type="button" className="b sm watchbtn" onClick={() => setLobbyWatch(true)}>👁️ Just watch</button></>))}
            {roster}
            {me && <ReadyToggle on={!!S.ready[pid]} onChange={(v) => room.act('ready', { on: v })} />}
            {me && (<div className="teamup">
              {incoming.map((p) => <div key={p.pid} className="pairreq" role="alert"><span>🤝 <b>{first(p.name)}</b> wants to team up</span><button type="button" className="b sm go" onClick={() => room.act('pairOk', { from: p.pid })}>Accept</button><button type="button" className="b sm" onClick={() => room.act('pairNo', { from: p.pid })}>No thanks</button></div>)}
              {mineAsk && S.players.find((p) => p.pid === mineAsk) ? <p className="small">⏳ Waiting for {first(S.players.find((p) => p.pid === mineAsk).name)} to accept…</p> : (
                <form className="row" onSubmit={(e) => { e.preventDefault(); if (pairTo) { room.act('pair', { to: pairTo }); setPairTo(''); } }}>
                  <label className="small" htmlFor="rpair">🤝 Team up with</label>
                  <select id="rpair" className="in sm" value={pairTo} onChange={(e) => setPairTo(e.target.value)}><option value="">choose a player…</option>{S.players.filter((p) => p.pid !== pid && p.team !== me.team).map((p) => <option key={p.pid} value={p.pid}>{p.name}</option>)}</select>
                  <button className="b sm" disabled={!pairTo}>Ask</button></form>)}
            </div>)}
            {host && (<><InviteBox link={link} code={S.room} onPost={onPost} players={(S.players || []).map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, team: p.team }))} />
              <p className="small">{Object.values(S.ready).filter(Boolean).length} of {S.players.length} ready</p>
              <button className="b big go full" disabled={!S.players.length} onClick={() => room.hostEvent('start')}>Start the race ▶</button></>)}
            {!host && me && <p className="small">You're in {teamOf(me.team).name} driving the {CLASSES[me.cls].name}! Waiting for the organiser… 🏎️</p>}
          </div>
          <div className="side"><div className="panel dashintro"><h3>How to play</h3><TurboHowTo /></div>
            <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {inRace && (
        <div className="gamegrid playing tankgrid">
          <div className="boardwrap tankwrap turbowrap" ref={wrapRef} onPointerDownCapture={() => { if (pad) upgradeFull(); }}>
            <div className="tankstage"><canvas ref={canvasRef} className="tankcanvas turbocanvas" aria-label="Turbo Drift race" tabIndex={0} onContextMenu={(e) => e.preventDefault()} />
              {count != null && <div className="countdown" key={count}>{count}</div>}
              <div className="dashfs"><SoundToggle music /><FullscreenButton target={wrapRef} label="Full screen" landscape /></div>
              {me && pad && !S.res[pid].finishedAt && <TouchPad game={game} />}</div>
            {me && !pad && !S.res[pid].finishedAt && <ActionBar game={game} />}
            {me && <p className="small center padhint">{pad ? <button type="button" className="link" onClick={() => setPad(false)}>Use the keyboard</button> : <>W/↑ gas · A D steer · Space drift · Shift nitro · F fire · E ram · <button type="button" className="link" onClick={() => setPad(true)}>Show touch controls</button></>} · <button type="button" className="link" onClick={() => setHelp(true)}>❓ How to play</button></p>}
            {(!me || S.res[pid].finishedAt) && (<div className="watchpick" role="group" aria-label="Who to watch"><span>👁️ Watch:</span>
              {me && <button type="button" className={'b sm' + (!follow ? ' on' : '')} onClick={() => setFollow(false)}>My car</button>}
              <button type="button" className={'b sm' + (follow && !watchPid ? ' on' : '')} onClick={() => { setFollow(true); setWatchPid(null); }}>🏆 Leader</button>
              {S.players.filter((p) => p.pid !== pid).map((p) => <button key={p.pid} type="button" className={'b sm' + (watchPid === p.pid ? ' on' : '')} style={{ borderColor: teamOf(p.team).color }} onClick={() => { setFollow(true); setWatchPid(p.pid); }}>{first(p.name)}</button>)}
              {!me && !host && !asked && !(spect && spect.byHost) && S.players.length < S.max && <button type="button" className="b sm go" onClick={() => { const nm = name.trim() || 'Player'; store.set('tm-name', nm); room.act('join', { name: nm, avatar, cls }); }}>✋ Ask to join</button>}
              {asked && <small>Asked to join · waiting for the organiser</small>}
              {!me && <button type="button" className="link" onClick={() => setHelp(true)}>❓ How to play</button>}</div>)}
          </div>
          <div className="side"><div className="panel"><h3>Live laps & sectors</h3>{board}</div><div className="panel"><h3>Teams</h3>{roster}</div>
            <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {S.phase === 'over' && (
        <div className="gamegrid">
          <div className="panel dashresult">
            <p className="kick">Final result</p>
            <h2>{S.winner ? `🏆 ${teamOf(S.winner).name} win!` : 'Race over'}</h2>
            {me && <p className={'verdict ' + (S.winner === me.team ? 'win' : 'lose')}>{S.winner === me.team ? 'Victory lap! Your team took it 🏎️💨' : 'Great race! Rematch? 🔁'}</p>}
            <ol className="tankpodium">{S.teamRank.map((t, i) => <li key={t.id} style={{ '--tc': t.color }}><b>{['🥇', '🥈', '🥉', '4'][i]}</b> {t.name}<span>{t.points} pts</span></li>)}</ol>
            {S.fastest && <p className="small">⚡ Fastest lap: <b>{S.fastest.name}</b> · {fmtLap(S.res[S.fastest.pid].best)}</p>}
            {board}
            {host ? <RunItBack room={room} /> : <><p className="small">If the organiser runs it back, you join the new game by yourself.</p><LiveGames except={S.room} /></>}
          </div>
          <div className="side"><div className="panel"><h3>Teams</h3>{roster}</div></div>
        </div>
      )}
      {help && <div className="modalback" role="presentation" onClick={() => setHelp(false)}><div className="modal wide" role="dialog" aria-modal="true" aria-label="How to play Turbo Drift" onClick={(e) => e.stopPropagation()}>
        <header className="mhead"><h3>🏎️ How to play Turbo Drift</h3><button type="button" className="ib" onClick={() => setHelp(false)} aria-label="Close">✕</button></header><TurboHowTo /></div></div>}
      {comms && <CommsDock comms={comms} me={host && !me ? { name: 'Organiser', host: true } : me ? { name: me.name, avatar: me.avatar, host } : { name: (name.trim() || 'Spectator') + ' 👁️', avatar }} people={[...S.players, ...poolList(S.spect)]} kicked={S.kicked || []} forced={forcedOf(S, 'host-' + S.room)} />}
    </div>
  );
}
