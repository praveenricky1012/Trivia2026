// Crowd Mode on screen: spectators back a winner; players and the organiser see what the crowd thinks;
// at the end, everyone sees who called it.
import React, { useState } from 'react';
import { crowdOptions, crowdOpen, crowdTally, isPlayer, isOver, startedAt, CROWD_WINDOW } from './crowd.js';
import { store } from './ui.jsx';
import { sfx } from './sfx.js';

export function CrowdPanel({ room, S, pid, host }) {
  const [name, setName] = useState(() => store.get('tm-name', '') || '');
  if (!S) return null;
  const opts = crowdOptions(S);
  if (opts.length < 2) return null;
  const now = room.now(), t = crowdTally(S, room.log());
  const watcher = !host && !isPlayer(S, pid);
  const mine = t.picks[pid], open = crowdOpen(S, now), over = isOver(S);
  if (!watcher && (!t.total || (!over && S.phase !== 'lobby'))) return null;   // players see it in the lobby and at the end, never mid-game
  const pct = (id) => (t.total ? Math.round(((t.counts[id] || 0) * 100) / t.total) : 0);
  const label = (id) => (opts.find((o) => o.id === id) || { label: '?' }).label;
  const back = (id) => { const nm = name.trim().slice(0, 24) || 'Spectator'; store.set('tm-name', nm); sfx('ui', 'pop'); room.act('crowd', { pick: id, name: nm }); };
  const left = startedAt(S) ? Math.max(0, Math.ceil((startedAt(S) + CROWD_WINDOW - now) / 1000)) : null;
  return (
    <section className={'crowd' + (watcher ? ' fan' : '')} aria-label="Crowd Mode">
      <div className="crowdhead"><h3>📣 Crowd Mode</h3><small>{t.total ? `${t.total} backing` : 'Spectators back a winner'}</small></div>
      {over ? (
        <p className="crowdres">{t.winner
          ? <>{t.callers.length ? <>🎯 <b>{t.callers.length}</b> of {t.total} called it: <b>{label(t.winner)}</b>.</> : <>Nobody in the crowd backed <b>{label(t.winner)}</b>. Upset! 😱</>}
            {watcher && mine && <span className={'verdict ' + (mine.pick === t.winner ? 'win' : 'lose')}>{mine.pick === t.winner ? ' You called it! 🎉' : ' Not this time.'}</span>}</>
          : 'No outright winner, so no one called it.'}</p>
      ) : watcher && open ? (
        <p className="small">Who wins? Back one{left != null ? ` · picks close in ${left} s` : ' before the start'}. You can change your mind until then.</p>
      ) : watcher ? <p className="small">Picks are closed. {mine ? <>You backed <b>{label(mine.pick)}</b>.</> : 'You can back a winner next game.'}</p>
        : <p className="small">The crowd’s favourite: <b>{t.favourite ? label(t.favourite) : '…'}</b></p>}
      {watcher && open && !over && <input className="in crowdname" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Your name (optional)" aria-label="Your name for Crowd Mode" />}
      <ul className="crowdopts">{opts.map((o) => (
        <li key={o.id} className={(mine && mine.pick === o.id ? 'mine ' : '') + (t.winner === o.id ? 'won' : '')}>
          {watcher && open && !over
            ? <button type="button" className="b sm" onClick={() => back(o.id)} aria-pressed={!!(mine && mine.pick === o.id)}>{mine && mine.pick === o.id ? '✅ ' : ''}{o.label}</button>
            : <span className="clabel">{t.winner === o.id ? '🏆 ' : ''}{o.label}</span>}
          <span className="cbar" aria-hidden="true"><i style={{ width: pct(o.id) + '%', background: o.color || undefined }} /></span>
          <small>{pct(o.id)}%</small>
        </li>))}</ul>
    </section>
  );
}
