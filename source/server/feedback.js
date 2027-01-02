// Raxy-Gaming.PK Help page messages: the checks, shared by the server (inbox.js), the Help page and the tests.
// Plain functions only, so they run anywhere.
export const KINDS = ['problem', 'idea', 'behaviour', 'other'];
export const TOPICS = ['site', 'trivia', 'emoji', 'ludo', 'snakes', 'dash', 'devil', 'tank', 'turbo', 'daily', 'voice', 'app', 'other'];
export const LIMITS = { MIN_TEXT: 10, MAX_TEXT: 1000, MAX_CONTACT: 120, MAX_DEVICE: 120, KEEP: 1000, PER_10MIN: 3, PER_DAY: 10, PER_HOUR_ALL: 100, MIN_FORM_MS: 2500 };
const EMAIL = /^[^\s@<>"'`()]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*\.[A-Za-z]{2,24}$/;
const ROOM = /^[A-Z0-9][A-Z0-9-]{2,10}[A-Z0-9]$/;
// control characters, zero-width and direction-override characters out; line breaks kept only where asked
const ODD = /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
export function clean(s, n, lines = false) {
  if (typeof s !== 'string') return '';
  let t = s.replace(/\r\n?/g, '\n').replace(ODD, '');
  t = lines ? t.replace(/\t/g, ' ').replace(/\n{3,}/g, '\n\n') : t.replace(/[\t\n]+/g, ' ');
  return t.trim().slice(0, n);
}

// the Help form's message, checked field by field: { msg } to keep, { bot: true } to drop quietly, or { error }
export function checkFeedback(b) {
  if (!b || typeof b !== 'object') return { error: 'bad request' };
  if ((typeof b.hp === 'string' && b.hp.length) || !(Number(b.ms) >= LIMITS.MIN_FORM_MS)) return { bot: true };
  if (!KINDS.includes(b.kind)) return { error: 'Pick what your message is about.' };
  if (!TOPICS.includes(b.topic)) return { error: 'Pick which part of the site it is about.' };
  if (typeof b.text !== 'string' || b.text.length > LIMITS.MAX_TEXT * 2) return { error: 'Write up to 1000 characters.' };
  const text = clean(b.text, LIMITS.MAX_TEXT + 1, true);
  if (text.length < LIMITS.MIN_TEXT) return { error: 'Tell us a little more (at least 10 characters).' };
  if (text.length > LIMITS.MAX_TEXT) return { error: 'Write up to 1000 characters.' };
  const contact = clean(b.contact, LIMITS.MAX_CONTACT + 1);
  if (contact && (contact.length > LIMITS.MAX_CONTACT || !EMAIL.test(contact))) return { error: "That email address doesn't look right. Leave it empty if you don't need a reply." };
  const room = clean(b.room, 13).toUpperCase();
  if (room && !ROOM.test(room)) return { error: 'A room code has 4 to 12 letters, numbers or dashes.' };
  return { msg: { kind: b.kind, topic: b.topic, text, contact, room, device: clean(b.device, LIMITS.MAX_DEVICE) } };
}
