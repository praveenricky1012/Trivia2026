// "Run it back": one tap after a game ends starts the same game again with the same settings, and everyone who
// played joins the new game by themselves (same name, avatar, team and car). Anyone who left or was removed does not.
import React, { useEffect, useRef, useState } from 'react';
import { sfx } from './sfx.js';

// a new game script from the one that just ended: same settings, new game id and dice seed
export function rematchScript(sc) {
  const rest = { ...sc }; delete rest.gid; delete rest.seed; delete rest.createdAt;
  return { ...rest, gid: 'b' + Date.now().toString(36), seed: [...crypto.getRandomValues(new Uint32Array(4))].map((x) => x.toString(36)).join(''), createdAt: Date.now() };
}

// players: remember who I was in this game; when the organiser runs it back, join the new game the same way
export function useRunItBack(room, S, pid) {
  const mem = useRef({ gid: null, me: null, tried: null });
  const gid = (room.script && room.script.gid) || (S && S.gid) || null;
  useEffect(() => {
    if (!S || !gid || !Array.isArray(S.players)) return;
    const m = mem.current, me = S.players.find((p) => p.pid === pid);
    if (me) { m.gid = gid; m.me = me; return; }
    if (m.gid === gid) { m.me = null; return; }                    // left or removed from this game: don't follow into the next
    if (m.me && m.tried !== gid && S.phase === 'lobby' && !((S.spect || {})[pid]) && !(S.kicked || []).includes(pid)) {
      m.tried = gid;
      const { name, avatar, team, cls } = m.me;
      room.act('join', { name, ...(avatar ? { avatar } : {}), ...(team ? { team } : {}), ...(cls ? { cls } : {}) });
    }
  });
}

// the organiser's button on the final screen
export function RunItBack({ room, label = '🔁 Run it back' }) {
  const [busy, setBusy] = useState(false);
  if (!room.script) return null;
  const go = async () => { setBusy(true); sfx('ui', 'pop'); try { await room.publishScript(rematchScript(room.script)); } finally { setBusy(false); } };
  return (
    <div className="runback">
      <button type="button" className="b big go" onClick={go} disabled={busy}>{busy ? 'Starting…' : label}</button>
      <p className="small">Same game, same settings. Everyone who played joins the new lobby by themselves.</p>
    </div>
  );
}
