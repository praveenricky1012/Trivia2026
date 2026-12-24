// Tank Fire room: team lobby (pick a team or ask a teammate), the battle with keyboard/mouse or twin-stick touch
// controls, the live scoreboard and kill feed, results, spectating and the organiser's controls.
import React, { useEffect, useRef, useState } from 'react';
import { TankGame, TANK_VIEW, ITEM_ICON } from './tank.js';
import { ARENAS } from './tankmaps.js';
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
  const wrap = canvas && canvas.closest('.tankwrap'); if (!wrap) return;
  const fs = isFull(wrap), w = canvas.parentElement.clientWidth || wrap.clientWidth;
  const h = fs ? fullCanvasH(wrap, canvas) : Math.max(240, Math.min(w * 0.62, innerHeight * 0.74));
  // tall phone screens: keep at least 400 game pixels across so the track and the dashboard aren't blown up
  const vw = Math.min(TANK_VIEW.maxW, Math.max(400, Math.round((w / h) * TANK_VIEW.h))), dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.style.width = w + 'px'; canvas.style.height = Math.round(h) + 'px'; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  if (gm) gm.resize(vw, canvas.width / vw);
}
// a virtual thumb-stick: sets x,y in -1..1 while held
function Stick({ label, onMove, className }) {
  const ref = useRef(null), [knob, setKnob] = useState([0, 0]);
  const move = (e) => { const r = ref.current.getBoundingClientRect(), rad = r.width / 2; let x = (e.clientX - r.left - rad) / rad, y = (e.clientY - r.top - rad) / rad; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } setKnob([x, y]); onMove(x, y, true); };
  const end = () => { setKnob([0, 0]); onMove(0, 0, false); };
  return (
    <div ref={ref} className={'stick ' + (className || '')} aria-label={label} role="application"
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => { if (e.buttons || e.pointerType !== 'mouse') move(e); }} onPointerUp={end} onPointerCancel={end}>
      <span className="knob" style={{ transform: `translate(${knob[0] * 34}px, ${knob[1] * 34}px)` }} /><small>{label}</small>
    </div>
  );
}
function TouchPad({ game }) {
  const set = (patch) => { if (game.current) Object.assign(game.current.input, patch); };
  const hold = (key) => ({ onPointerDown: (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); set({ [key]: true }); }, onPointerUp: () => set({ [key]: false }), onPointerCancel: () => set({ [key]: false }), onContextMenu: (e) => e.preventDefault() });
  const tap = (key) => ({ onPointerDown: (e) => { e.preventDefault(); set({ [key]: true }); } });
  useEffect(() => { set({ assist: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="tankpad" aria-label="Tank controls">
      <Stick label="MOVE" onMove={(x, y) => set({ mx: x, my: y })} />
      <div className="tankbtns">
        <button type="button" className="tb fire" aria-label="Fire" {...hold('fire')}>FIRE</button>
        <button type="button" className="tb spec" aria-label="Special" {...tap('special')}>⭐</button>
        <button type="button" className="tb rel" aria-label="Reload" {...tap('reload')}>⟳</button>
      </div>
      <Stick label="AIM" className="aim" onMove={(x, y, on) => set({ ax: x, ay: y, aim: on })} />
    </div>
  );
}
// controls and rules, shown in the lobby and from the ❓ button during the battle
export function TankHowTo({ storm }) {
  return (
    <div className="howtotank">
      <div className="ctlcols">
        <div><h4>⌨️ Keyboard + mouse</h4><ul className="keys">
          <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrows · <b>Move</b></li>
          <li>🖱️ Mouse · <b>Aim</b></li>
          <li><kbd>Space</kbd> / <kbd>F</kbd> or left click (hold) · <b>Fire</b></li>
          <li><kbd>E</kbd> / <kbd>Q</kbd> / <kbd>Shift</kbd> · <b>Special</b> (power-up)</li>
          <li><kbd>R</kbd> · <b>Reload</b> · <kbd>M</kbd> · minimap on/off</li>
          <li>Or click the <b>FIRE · ⭐ · ⟳</b> buttons under the arena</li></ul></div>
        <div><h4>📱 Phone / tablet</h4><ul className="keys">
          <li>Left stick · <b>Move</b></li>
          <li>Right stick · <b>Aim</b> (push it all the way to keep firing)</li>
          <li><b>FIRE</b> button (hold) · fires where you aim, or at the nearest enemy</li>
          <li><b>⭐</b> · Special &nbsp; <b>⟳</b> · Reload</li>
          <li>Tip: tap ⛶ Full screen and turn your phone sideways</li></ul></div>
      </div>
      <h4>📜 Rules</h4>
      <ul className="howto">
        <li>👥 Teams of 2 (up to 4 teams). Pick a team or ask a teammate with 🤝 in the lobby.</li>
        <li>🏆 Most kills when the clock runs out wins; a tie goes to fewer deaths. Kill = 100 pts, crate = 10, barrel = 25.</li>
        <li>❤️ 100 HP. A shell does 25, a missile 60, a barrel blast up to 70. Destroyed? Back in 3 s with a 2 s shield.</li>
        <li>🔫 5 shells per load, then reload (1.6 s). Shells bounce off grey steel walls twice.</li>
        <li>📦 Crates break after 3 hits · 🛢️ barrels explode and set off nearby barrels · 🟫 mud slows you · 🌊 water blocks tanks, not shells · ➕ green pads heal.</li>
        <li>{ITEM_ICON.missile} missiles ×3 · {ITEM_ICON.triple} triple shot 10 s · {ITEM_ICON.shield} shield 5 s · {ITEM_ICON.speed} turbo 7 s · {ITEM_ICON.repair} +50 HP. Power-ups appear on the glowing rings every 18 s; press Special to use one.</li>
        <li>🤝 Teammates can't hurt each other unless the organiser turned on friendly fire (then a team kill costs 50 pts).</li>
        {storm && <li>🌀 From 40% of the match the storm closes in: outside the circle you lose health.</li>}
      </ul>
    </div>
  );
}
function ActionBar({ game }) {   // on-screen buttons for computers (also work with a mouse on touch laptops)
  const set = (patch) => { if (game.current) Object.assign(game.current.input, patch); };
  return (
    <div className="actionbar" aria-label="Tank actions">
      <button type="button" className="tb fire" onPointerDown={(e) => { e.preventDefault(); set({ fire: true }); }} onPointerUp={() => set({ fire: false })} onPointerLeave={() => set({ fire: false })}>FIRE <kbd>Space</kbd></button>
      <button type="button" className="b" onClick={() => set({ special: true })}>⭐ Special <kbd>E</kbd></button>
      <button type="button" className="b" onClick={() => set({ reload: true })}>⟳ Reload <kbd>R</kbd></button>
    </div>
  );
}
const fmtLeft = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function TankView({ room, pid, host, status, link, onExit, onClose, onPost, watchStart }) {
  useTick(room);
  const S = room.view(); const comms = useComms(room.net, pid);
  const [name, setName] = useState(store.get('tm-name', '') || ''), [avatar, setAvatar] = useState(savedAvatar);
  const [lobbyWatch, setLobbyWatch] = useState(!!watchStart), [watchPid, setWatchPid] = useState(null), [pairTo, setPairTo] = useState(''), [pad, setPad] = useState(touchy), [help, setHelp] = useState(false);
  const canvasRef = useRef(null), game = useRef(null), wrapRef = useRef(null), watchRef = useRef(null); watchRef.current = watchPid;
  const me = S && S.players.find((p) => p.pid === pid);
  const isMe = !!me;
  const inBattle = S && (S.phase === 'countdown' || S.phase === 'battle');
  const showArena = inBattle;
  // one engine per match on this screen (players drive; everyone else spectates)
  const meKey = me ? me.team : 'watch';
  useEffect(() => {
    if (!showArena || !canvasRef.current) return undefined;
    const gm = new TankGame(canvasRef.current, { room, pid, me: me ? { name: me.name, avatar: me.avatar, team: me.team } : null, arena: S.arena, view: () => room.view(), watch: () => watchRef.current });
    game.current = gm; if (/[?&]debug=1/.test(location.search)) window.__tank = gm;
    const f = () => fit(canvasRef.current, gm); f(); addEventListener('resize', f); document.addEventListener('fullscreenchange', f);
    return () => { removeEventListener('resize', f); document.removeEventListener('fullscreenchange', f); gm.destroy(); game.current = null; };
  }, [showArena, meKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // on a phone the arena fills the screen as the match starts (true full screen follows the first touch where allowed);
  // on a computer it scrolls into view
  useEffect(() => { const el = wrapRef.current; if (!inBattle || !el) return; if (pad && me) setFull(el, true, { real: false }); else if (el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [inBattle, isMe]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = S && S.phase === 'countdown' ? Math.max(1, Math.ceil((S.startAt - room.now()) / 1000)) : null;
  useEffect(() => { if (count != null) sfx('tank', 'count'); }, [count]);
  const battling = S && S.phase === 'battle';
  useEffect(() => { if (battling) { sfx('tank', 'go'); startMusic(120); } else stopMusic(); }, [battling]);
  useEffect(() => () => stopMusic(), []);
  const kills = me ? S.kills[pid] : 0;
  useEffect(() => { if (kills) sfx('tank', 'kill'); }, [kills]);
  useEffect(() => { if (S && S.phase === 'over') { confetti(null, 200); if (me && S.winner === me.team) { sfx('tank', 'win'); emojiBurst(['🏆', '💥', '🎉', '👑'], null); } } }, [S && S.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useRunItBack(room, S, pid);
  if (!S) return null;
  if (!host && (S.kicked || []).includes(pid)) return <Removed onExit={onExit} />;
  const arena = ARENAS[S.arena] || ARENAS[0];
  const teamOf = (id) => S.teams.find((t) => t.id === id) || S.teams[0];
  const join = (team) => { const nm = name.trim(); if (!nm) return; store.set('tm-name', nm); sfx('ui', 'pop'); room.act('join', { name: nm, avatar, team }); };
  const spect = (S.spect || {})[pid], asked = (S.waiting || {})[pid];
  const incoming = Object.entries(S.pairs || {}).filter(([, to]) => to === pid).map(([from]) => S.players.find((p) => p.pid === from)).filter(Boolean);
  const mineAsk = (S.pairs || {})[pid];
  const left = S.deadline ? S.deadline - room.now() : null;
  const roster = (
    <div className="tteams">{S.teams.map((t) => { const mem = S.players.filter((p) => p.team === t.id); return (
      <div key={t.id} className="tteam" style={{ '--tc': t.color }}>
        <h4>{t.name} <small>{mem.length}/{TANK_PER_TEAM}</small>{S.phase !== 'lobby' && <b className="tk">{S.teamKills[t.id]} 💥</b>}</h4>
        <ul>{mem.map((p) => <li key={p.pid}><AvatarFace avatar={p.avatar} name={p.name} size={26} ring={t.color} /><span>{p.name}{p.pid === pid ? ' (you)' : ''}</span>
          {S.phase === 'lobby' ? <ReadyMark on={!!S.ready[p.pid]} /> : <small className="kd">{S.kills[p.pid] || 0}/{S.deaths[p.pid] || 0}</small>}
          {host && S.phase === 'lobby' && <KickButton name={p.name} onKick={() => room.hostEvent('kick', { target: p.pid })} />}</li>)}
          {mem.length < TANK_PER_TEAM && S.phase === 'lobby' && <li className="slot">{me ? (me.team !== t.id ? <button type="button" className="b sm" onClick={() => room.act('team', { team: t.id })}>Switch here</button> : <small>Open seat</small>) : !host && !lobbyWatch && !spect && <button type="button" className="b sm go" disabled={!name.trim()} onClick={() => join(t.id)}>Join {t.name}</button>}</li>}
        </ul></div>); })}</div>
  );
  return (
    <div className="board-room tank-room">
      <div className="hbar"><div className="hid"><b className="htitle">💥 Tank Fire</b> <span className="pillcode">Room {S.room}</span> <Conn st={status} />{host && <span className="hostpill">Organiser</span>}</div>
        <div className="hctl">
          <SoundToggle music />
          {left != null && <span className={'turnclock' + (left <= 30000 ? ' hurry' : '')}>⏱️ {fmtLeft(left)} left</span>}
          {host && <ManagePlayers players={S.players.map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, online: room.online(p.pid), extra: teamOf(p.team).name }))} watching={poolList(S.spect)} waiting={poolList(S.waiting)} kicked={S.kicked} kickedNames={S.kickedNames} vmuted={S.vmuted} muteAll={S.muteAll} act={(t, d) => room.hostEvent(t, d)} admitNote={S.startAt ? 'Joins the team with a free seat and spawns at its base.' : null} />}
          {host && battling && <button className="b sm red" onClick={() => room.hostEvent('end')}>End match</button>}
          {!host && me && S.phase !== 'over' && <button className="b sm" onClick={() => room.act('spec')} title="Stop playing and watch">👁️ Spectate</button>}
          {host && onClose ? <button className="b sm" onClick={onClose}>Close room</button> : <button className="b sm" onClick={onExit}>Leave</button>}
        </div></div>
      <p className="gen"><span className="genpulse" aria-hidden="true" />{arena.icon} <b>{arena.name}</b> · {S.limitMs / 60000} min · {S.teams.length} teams of {TANK_PER_TEAM}{S.ff ? ' · friendly fire ON' : ''}{S.storm ? ' · 🌀 storm' : ''}</p>
      <CrowdPanel room={room} S={S} pid={pid} host={host} />
      {host && S.phase !== 'lobby' && <CornerCode code={S.room} />}
      {S.phase === 'lobby' && (
        <div className="gamegrid">
          <div className="panel">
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
                  <label className="small" htmlFor="tpair">🤝 Team up with</label>
                  <select id="tpair" className="in sm" value={pairTo} onChange={(e) => setPairTo(e.target.value)}><option value="">choose a player…</option>{S.players.filter((p) => p.pid !== pid && p.team !== me.team).map((p) => <option key={p.pid} value={p.pid}>{p.name}</option>)}</select>
                  <button className="b sm" disabled={!pairTo}>Ask</button></form>)}
            </div>)}
            {host && (<><InviteBox link={link} code={S.room} onPost={onPost} players={(S.players || []).map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, team: p.team }))} />
              <p className="small">{Object.values(S.ready).filter(Boolean).length} of {S.players.length} ready</p>
              <button className="b big go full" disabled={S.players.length < 2} onClick={() => room.hostEvent('start')}>Start the battle ▶</button>
              {S.players.length < 2 && <p className="small">Needs at least 2 players.</p>}</>)}
            {!host && me && <p className="small">You're in {teamOf(me.team).name}! Waiting for the organiser to start… 💥</p>}
          </div>
          <div className="side"><div className="panel dashintro"><h3>How to play</h3><TankHowTo storm={S.storm} /></div>
            <ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {inBattle && (
        <div className="gamegrid playing tankgrid">
          <div className="boardwrap tankwrap" ref={wrapRef} onPointerDownCapture={() => { if (pad) upgradeFull(); }}>
            <div className="tankstage"><canvas ref={canvasRef} className="tankcanvas" aria-label="Tank Fire arena" tabIndex={0} onContextMenu={(e) => e.preventDefault()} />
              {count != null && <div className="countdown" key={count}>{count}</div>}
              <div className="dashfs"><SoundToggle music /><FullscreenButton target={wrapRef} label="Full screen" landscape /></div>
              {me && pad && <TouchPad game={game} />}</div>
            {me && !pad && <ActionBar game={game} />}
            {me && <p className="small center padhint">{pad ? <button type="button" className="link" onClick={() => setPad(false)}>Use keyboard + mouse</button> : <>WASD move · mouse aim · Space fire · E special · R reload · <button type="button" className="link" onClick={() => setPad(true)}>Show touch controls</button></>} · <button type="button" className="link" onClick={() => setHelp(true)}>❓ How to play</button></p>}
            {!me && <p className="small center padhint"><button type="button" className="link" onClick={() => setHelp(true)}>❓ How to play</button></p>}
            {!me && (<div className="watchpick" role="group" aria-label="Who to watch"><span>👁️ Watch:</span>
              <button type="button" className={'b sm' + (!watchPid ? ' on' : '')} onClick={() => setWatchPid(null)}>Auto</button>
              {S.players.map((p) => <button key={p.pid} type="button" className={'b sm' + (watchPid === p.pid ? ' on' : '')} style={{ borderColor: teamOf(p.team).color }} onClick={() => setWatchPid(p.pid)}>{first(p.name)}</button>)}
              {!host && !asked && !(spect && spect.byHost) && S.players.length < S.max && <button type="button" className="b sm go" onClick={() => { const nm = name.trim() || 'Player'; store.set('tm-name', nm); room.act('join', { name: nm, avatar }); }}>✋ Ask to join</button>}
              {asked && <small>Asked to join · waiting for the organiser</small>}</div>)}
          </div>
          <div className="side"><div className="panel"><h3>Scoreboard</h3>{roster}</div><ul className="feed gfeed">{S.events.map((e, i) => <li key={e.at + '-' + i} className={'k-' + (e.kind || '')}>{e.text}</li>)}</ul></div>
        </div>
      )}
      {S.phase === 'over' && (
        <div className="gamegrid">
          <div className="panel dashresult">
            <p className="kick">Final result</p>
            <h2>{S.winner ? `🏆 ${teamOf(S.winner).name} win!` : "It's a draw! 🤝"}</h2>
            {me && <p className={'verdict ' + (S.winner === me.team ? 'win' : 'lose')}>{S.winner === me.team ? 'Victory! Your team ruled the arena 💥' : S.winner ? 'Good fight! Rematch? 🔁' : 'Evenly matched!'}</p>}
            <ol className="tankpodium">{S.rank.map((t, i) => <li key={t.id} style={{ '--tc': t.color }}><b>{['🥇', '🥈', '🥉', '4'][i]}</b> {t.name}<span>{t.kills} kills · {t.deaths} deaths · {t.points} pts</span></li>)}</ol>
            {S.mvp && <p className="small">⭐ MVP: <b>{S.mvp.name}</b> · {S.kills[S.mvp.pid]} kills · {S.points[S.mvp.pid]} pts</p>}
            {host ? <RunItBack room={room} /> : <><p className="small">If the organiser runs it back, you join the new game by yourself.</p><LiveGames except={S.room} /></>}
          </div>
          <div className="side"><div className="panel"><h3>Teams</h3>{roster}</div></div>
        </div>
      )}
      {help && <div className="modalback" role="presentation" onClick={() => setHelp(false)}><div className="modal wide" role="dialog" aria-modal="true" aria-label="How to play Tank Fire" onClick={(e) => e.stopPropagation()}>
        <header className="mhead"><h3>💥 How to play Tank Fire</h3><button type="button" className="ib" onClick={() => setHelp(false)} aria-label="Close">✕</button></header><TankHowTo storm={S.storm} /></div></div>}
      {comms && <CommsDock comms={comms} me={host && !me ? { name: 'Organiser', host: true } : me ? { name: me.name, avatar: me.avatar, host } : { name: (name.trim() || 'Spectator') + ' 👁️', avatar }} people={[...S.players, ...poolList(S.spect)]} kicked={S.kicked || []} forced={forcedOf(S, 'host-' + S.room)} />}
    </div>
  );
}
