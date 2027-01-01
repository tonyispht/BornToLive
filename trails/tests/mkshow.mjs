import fs from 'node:fs'; import { fix } from './ready.mjs'; import c from 'node:crypto';
const repo = fs.readFileSync('../aishowcase/worker/worker.js','utf8'); let t = fix(fs.readFileSync('live-show.js','utf8'))[0];
const a = repo.indexOf('\n/* ---------- "Fix with Claude"'), b = repo.indexOf('\nasync function admin(req, env, parts) {'), block = repo.slice(a, b);
const L = repo.split('\n'), l1 = L.find((x) => x.startsWith("  if (parts[0] === 'fix'")), l2 = L.find((x) => x.startsWith("  if (area === 'fix'"));
const E = [["\nasync function admin(req, env, parts) {", block], ["  if (parts[0] === 'donors' && parts.length <= 2)", l1 + '\n'], ["  if (area === 'board' && req.method === 'POST')", l2 + '\n']];
for (const [x, y] of E) { if (t.split(x).length !== 2) throw Error(x); t = t.replace(x, () => y + x); }
fs.writeFileSync('new-show.js', t); fs.writeFileSync('show-edits.json', JSON.stringify(E)); console.log(t.length, JSON.stringify(E).length, c.createHash('sha256').update(t).digest('hex'));
