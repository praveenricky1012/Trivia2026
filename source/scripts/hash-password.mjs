// Turns the organiser password into the stored form the server checks: pbkdf2-sha256$<rounds>$<salt>$<hash>.
// Reads the password from the ORGANISER_PASSWORD environment variable (never from the command line, which
// shells keep in history) and prints only the hash.   ORGANISER_PASSWORD='…' node scripts/hash-password.mjs
import { webcrypto as crypto } from 'node:crypto';
const pw = process.env.ORGANISER_PASSWORD;
if (!pw || pw.length < 8) { console.error('Set ORGANISER_PASSWORD (at least 8 characters).'); process.exit(1); }
const ROUNDS = 100000;   // the most Cloudflare Workers allow
const b64u = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, key, 256);
process.stdout.write(`pbkdf2-sha256$${ROUNDS}$${b64u(salt)}$${b64u(bits)}\n`);
