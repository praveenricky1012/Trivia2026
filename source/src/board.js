// The dashboard announcement board: the organiser posts room codes and notes; everyone on the home page sees
// them live and joins a room with one tap. It lives in its own room on the same relays / game server.
// Posts are signed with the organiser key, so nobody else can write to the board (fake copies are ignored).
import { openNet } from './net.js';
import { signAsOrganiser, verifyOrganiser } from './auth.js';

export const BOARD_ROOM = 'MCT-BOARD';
export const RESERVED_CODES = new Set([BOARD_ROOM, 'DEMO26']);
// room codes: 4 to 12 letters, digits and dashes (no dash at either end), e.g. FRIDAY-99, TANKWAR, Q7K2MA
export const CODE_RE = /^[A-Z0-9][A-Z0-9-]{2,10}[A-Z0-9]$/;
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 12);
export const validCode = (c) => CODE_RE.test(c) && !RESERVED_CODES.has(c);
const WORDS = ['FRIDAY', 'TANKWAR', 'CHAI', 'QUIZ', 'TURBO', 'DEVIL', 'LUDO', 'ROCKET', 'MASALA', 'NINJA', 'PIXEL', 'THUNDER', 'BOLT', 'COMET'];
export function funCode() { const a = new Uint32Array(2); crypto.getRandomValues(a); return `${WORDS[a[0] % WORDS.length]}-${10 + (a[1] % 90)}`; }

const MAX_POSTS = 20, KEEP_MS = 7 * 24 * 3600 * 1000;
const rid = () => Math.random().toString(36).slice(2, 10);
const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
export function cleanPost(p) {
  if (!p || typeof p !== 'object') return null;
  const code = cleanCode(p.code);
  const post = { id: clip(p.id, 16) || rid(), at: Number(p.at) || 0, text: clip(p.text, 200), code: validCode(code) ? code : null, game: clip(p.game, 24) || null };
  return post.text || post.code ? post : null;
}

export class AnnounceBoard {
  constructor() { this.posts = []; this.at = 0; this.listeners = new Set(); this.status = null; this.ready = false; }
  start(token) {   // token: the organiser's game-server login, needed to write when the game server is on
    this.net = openNet(BOARD_ROOM, { topics: ['g'], host: !!token, token }).start((st) => { this.status = st; this.emit(); });
    this.unsub = this.net.sub('g', (m) => this.onBoard(m));
    this.readyT = setTimeout(() => { this.ready = true; this.emit(); }, 3500);   // nothing posted yet
    return this;
  }
  stop() { clearTimeout(this.readyT); this.unsub && this.unsub(); try { this.net.close(false); } catch { /* closed */ } this.listeners.clear(); }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { this.listeners.forEach((fn) => fn()); }
  async onBoard(m) {
    if (!m || !m.body) return;
    let b; try { b = JSON.parse(m.body); } catch { return; }
    if (!b || b.kind !== 'mct-board' || !(Number(b.at) > this.at)) return;   // keep the newest board only
    if (!(await verifyOrganiser(m.body, m.sig))) return;                    // not written by the organiser
    if (!(Number(b.at) > this.at)) return;
    this.at = Number(b.at); this.posts = (Array.isArray(b.posts) ? b.posts : []).map(cleanPost).filter(Boolean).slice(0, MAX_POSTS);
    this.ready = true; this.emit();
  }
  visible(now = Date.now()) { return this.posts.filter((p) => now - p.at < KEEP_MS).sort((a, b) => b.at - a.at); }
  // organiser only: publish the whole board (newest first), signed
  async publish(posts) {
    const at = Math.max(Date.now(), this.at + 1);
    const clean = posts.map(cleanPost).filter(Boolean).filter((p) => at - p.at < KEEP_MS).slice(0, MAX_POSTS);
    const body = JSON.stringify({ kind: 'mct-board', room: BOARD_ROOM, at, posts: clean });
    const sig = await signAsOrganiser(body);
    const m = { id: rid(), body, sig };
    this.net.pub('g', m, true);
    await this.onBoard(m);
  }
  async post({ text, code, game }) { return this.publish([{ id: rid(), at: Date.now(), text, code, game }, ...this.visible()]); }
  async remove(id) { return this.publish(this.visible().filter((p) => p.id !== id)); }
  async clear() { return this.publish([]); }
}
