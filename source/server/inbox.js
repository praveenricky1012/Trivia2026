// Raxy-Gaming.PK help and feedback inbox: one Durable Object.
//  • anyone on the site can send a message from the Help page (a problem, an idea, a report about someone's
//    behaviour, anything else); only the organiser can read, mark and delete them: the Worker checks the organiser
//    session first and only then sets x-raxy-host (it builds these requests itself, so the header can't come from outside)
//  • plain text only, 10 to 1000 characters; an optional email (so the organiser can reply) and room code
//  • each network can send 3 messages in 10 minutes and 10 a day, the whole site 100 an hour; the same text twice in a
//    day from one network is kept once; a hidden field and a minimum time on the form quietly turn away bots
//  • at most 1000 messages are kept: when full, the oldest finished ones make room; messages still to read are never
//    pushed out (a flood can't erase them), so a full inbox of unread messages refuses new ones until some are done
//  • networks are stored only as a salted hash, used for the limits above and never shown
import { DurableObject } from 'cloudflare:workers';
import { sha256, json } from './security.js';
import { LIMITS, checkFeedback } from './feedback.js';

export class Inbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS msgs (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, topic TEXT NOT NULL,
      text TEXT NOT NULL, contact TEXT NOT NULL, room TEXT NOT NULL, device TEXT NOT NULL, iph TEXT NOT NULL, fp TEXT NOT NULL, status TEXT NOT NULL)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS msgs_at ON msgs (at)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS msgs_iph ON msgs (iph, at)`);
  }
  now() { return Date.now(); }
  sql(q, ...a) { return this.ctx.storage.sql.exec(q, ...a).toArray(); }
  count(q, ...a) { return this.sql(q, ...a)[0].n; }
  counts() { const r = {}; for (const s of ['new', 'done']) r[s] = this.count('SELECT COUNT(*) AS n FROM msgs WHERE status = ?', s); return r; }

  async fetch(req) {
    const url = new URL(req.url), now = this.now();
    if (req.method === 'POST' && url.pathname === '/send') {
      let b; try { b = await req.json(); } catch { return json({ error: 'bad request' }, 400); }
      const c = checkFeedback(b);
      if (c.error) return json({ error: c.error }, 400);
      if (c.bot) return json({ ok: true });   // a bot learns nothing
      const iph = await sha256('raxy-inbox:' + (req.headers.get('x-raxy-ip') || 'local'));
      const slow = { 'retry-after': '600' };
      if (this.count('SELECT COUNT(*) AS n FROM msgs WHERE iph = ? AND at > ?', iph, now - 600000) >= LIMITS.PER_10MIN
        || this.count('SELECT COUNT(*) AS n FROM msgs WHERE iph = ? AND at > ?', iph, now - 86400000) >= LIMITS.PER_DAY) return json({ error: "You've sent a few messages already. Please try again a little later." }, 429, slow);
      if (this.count('SELECT COUNT(*) AS n FROM msgs WHERE at > ?', now - 3600000) >= LIMITS.PER_HOUR_ALL) return json({ error: 'Lots of messages are arriving right now. Please try again in a while.' }, 429, slow);
      const fp = await sha256(c.msg.text.toLowerCase().replace(/\s+/g, ' '));
      if (this.sql('SELECT id FROM msgs WHERE iph = ? AND fp = ? AND at > ?', iph, fp, now - 86400000).length) return json({ ok: true });   // already have it
      const total = this.count('SELECT COUNT(*) AS n FROM msgs');
      if (total >= LIMITS.KEEP) {
        const room = total - LIMITS.KEEP + 1, done = this.count("SELECT COUNT(*) AS n FROM msgs WHERE status = 'done'");
        if (done < room) return json({ error: 'The inbox is full right now. Please try again later.' }, 503, slow);
        this.sql("DELETE FROM msgs WHERE id IN (SELECT id FROM msgs WHERE status = 'done' ORDER BY at ASC LIMIT ?)", room);
      }
      const m = c.msg;
      this.sql('INSERT INTO msgs (at, kind, topic, text, contact, room, device, iph, fp, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', now, m.kind, m.topic, m.text, m.contact, m.room, m.device, iph, fp, 'new');
      return json({ ok: true });
    }
    // everything below: the organiser's inbox (the Worker has checked the session)
    if (req.headers.get('x-raxy-host') !== '1') return json({ error: 'not found' }, 404);
    if (req.method === 'GET' && url.pathname === '/list') {
      const st = ['new', 'done', 'all'].includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'new';
      const cols = 'id, at, kind, topic, text, contact, room, device, status';   // never the network hash
      const msgs = st === 'all' ? this.sql(`SELECT ${cols} FROM msgs ORDER BY at DESC, id DESC LIMIT 200`) : this.sql(`SELECT ${cols} FROM msgs WHERE status = ? ORDER BY at DESC, id DESC LIMIT 200`, st);
      return json({ counts: this.counts(), msgs });
    }
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    let b; try { b = await req.json(); } catch { return json({ error: 'bad request' }, 400); }
    const id = Number(b && b.id);
    if (!Number.isInteger(id) || id < 1) return json({ error: 'bad request' }, 400);
    if (url.pathname === '/mark') {
      if (!['new', 'done'].includes(b.status)) return json({ error: 'bad request' }, 400);
      this.sql('UPDATE msgs SET status = ? WHERE id = ?', b.status, id);
      return json({ ok: true, counts: this.counts() });
    }
    if (url.pathname === '/delete') { this.sql('DELETE FROM msgs WHERE id = ?', id); return json({ ok: true, counts: this.counts() }); }
    return json({ error: 'not found' }, 404);
  }
}
