// An attacker who skips the app and tries to create a room by talking to the game server directly
// (a player connection publishing its own game script). The server must drop it.
import WebSocket from 'ws';
const [, , base, room, type] = process.argv;
const ws = new WebSocket(`${base.replace(/^http/, 'ws').replace(/\/$/, '')}/ws/room/${room}`, { headers: { origin: base.replace(/\/$/, '') } });
ws.on('open', () => {
  const body = JSON.stringify(type === 'trivia'
    ? { gid: 'gfake', v: 1, room, title: 'Hacked quiz', teams: [{ id: 'A', name: 'X' }, { id: 'B', name: 'Y' }], roster: [], maxPlayers: 10, teamMode: 'auto', qs: [], plan: [], revealMs: 5000, createdAt: Date.now() }
    : { type, gid: 'bfake', v: 1, room, seed: 'x', createdAt: Date.now() });
  ws.send(JSON.stringify({ op: 'pub', topic: 'g', msg: { id: 'fake1', body }, retain: true }));
  setTimeout(() => { console.log('forged room sent:', room); ws.close(); }, 400);
});
ws.on('error', (e) => { console.error(e.message); process.exit(1); });
