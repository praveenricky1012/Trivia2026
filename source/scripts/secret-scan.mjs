// Fails the build if anything that looks like a secret is tracked in git: private keys, Cloudflare tokens,
// stored password hashes, filled-in secret assignments, or local secret files.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const RULES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/pbkdf2-sha256\$\d+\$[A-Za-z0-9_-]{16,}\$[A-Za-z0-9_-]{30,}/, 'stored password hash'],
  [/\b(CLOUDFLARE_API_TOKEN|ORGANISER_PASSWORD|ORGANISER_PASSWORD_HASH|CLOUDFLARE_ACCOUNT_ID)\s*[=:]\s*["']?[A-Za-z0-9_$\-]{8,}/, 'secret assignment'],
  [/\bgh[pousr]_[A-Za-z0-9]{36,}\b/, 'GitHub token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS key'],
];
const BAD_FILES = [/(^|\/)\.dev\.vars$/, /(^|\/)\.env$/, /(^|\/)\.env\.(local|production)$/, /organiser_key\.json$/];
let hits = 0;
for (const f of files) {
  if (BAD_FILES.some((re) => re.test(f))) { console.error(`secret file tracked: ${f}`); hits++; continue; }
  if (/package-lock\.json$|\.(png|jpg|woff2|ico|mp4|gif)$/.test(f)) continue;
  let st; try { st = statSync(f); } catch { continue; } if (st.size > 3e6) continue;
  const text = readFileSync(f, 'utf8');
  for (const [re, what] of RULES) { const m = text.match(re); if (m && !/secrets\.|\$\{\{|example|REPLACE|<|your-/i.test(text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20))) { console.error(`${what} in ${f}: ${m[0].slice(0, 24)}…`); hits++; } }
}
if (hits) { console.error(`secret scan: ${hits} problem(s)`); process.exit(1); }
console.log(`secret scan: ${files.length} tracked files clean`);
