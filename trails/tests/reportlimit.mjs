import { Miniflare } from 'miniflare'; import fs from 'node:fs';
// reportlimit.mjs <server file> <max>: how many problem reports one address may send in a day (owner, 2027-01-02: "increase the bug report limit to 20 a day"; it was 10).
// Runs the very file that goes live, here, with miniflare (its own empty database); nothing is sent anywhere. <max> reports must be taken, the next one refused
// until tomorrow; another address is not held up by it, a report sent twice is not counted twice, and the owner's phone is told of the first ones only.
// Used: the live code of the four servers before (10) and after (20). The showcase server also wants /home/claude/aishowcase/worker/schema.sql.
const [file, max0] = process.argv.slice(2), max = +max0, code = fs.readFileSync(file, 'utf8'), room = code.includes('TrailRoom'); let alerts = 0;
const { Response } = await import('miniflare'), mf = new Miniflare({ modules: [{ type: 'ESModule', path: '/w.js', contents: code }], modulesRoot: '/', compatibilityDate: '2026-06-01', bindings: { SALT: 'x', ADMIN_KEY: 'goodkey', NTFY_TOPIC: 't', SITE_URL: 'https://x/' }, d1Databases: { DB: 'x' },
  ...(room ? { durableObjects: { TRAIL: { className: 'TrailRoom', useSQLite: true } }, serviceBindings: { SHOWCASE: async () => { alerts++; return new Response('{}'); } } } : {}), outboundService: async () => { alerts++; return new Response('{}'); } });
const db = await mf.getD1Database('DB');
if (!room) for (const s of fs.readFileSync('/home/claude/aishowcase/worker/schema.sql', 'utf8').replace(/--.*$/gm, '').split(';').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) await db.prepare(s).run();
const send = async (ip, n, key = `report-key-${ip.replace(/\./g, '-')}-${String(n).padStart(4, '0')}`) => { const r = await mf.dispatchFetch('http://x/api/report', { method: 'POST', body: JSON.stringify({ key, kind: 'bug', text: `Report number ${n}: the bridge at mile 12 is missing a plank.`, visitor: 'visitor-0123456789abcdef', info: { mile: 12.3, v: 'v2027.01.02.1613' } }), headers: { 'CF-Connecting-IP': ip, 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/159', Origin: 'https://tonyispht.github.io' } }); let j = {}; try { j = await r.json(); } catch { /* no JSON */ } return [r.status, j]; };
let bad = 0; const ok = (n, good, seen) => { console.log(good ? 'ok  ' : 'FAIL', n, good ? '' : JSON.stringify(seen).slice(0, 300)); if (!good) bad++; };
const got = []; for (let n = 1; n <= max; n++) got.push(await send('1.1.1.1', n));
ok(`the first ${max} reports of a day from one address are all taken`, got.every(([s, j]) => s === 200 && j.ok && /^[A-Z]{2,3}-\d+$/.test(j.id)), got.map((g) => g[0]).join(' ') + ' ' + JSON.stringify(got.find(([s]) => s !== 200)));
const over = await send('1.1.1.1', max + 1); ok(`report ${max + 1} is refused until tomorrow`, over[0] === 429 && /tomorrow/i.test(over[1].error || ''), over);
const over2 = await send('1.1.1.1', max + 2); ok('and so is the one after it', over2[0] === 429, over2);
const again = await send('1.1.1.1', 3); ok('a report that was taken and is sent again (a lost answer) gets its number back, also past the limit', again[0] === 200 && again[1].id === got[2][1].id, [again, got[2]]);
const other = await send('2.2.2.2', 1); ok('somebody at another address is not held up', other[0] === 200 && other[1].ok, other);
const rows = await db.prepare('SELECT COUNT(*) AS n FROM gp_reports').first(); ok(`the inbox holds ${max + 1} reports, none of the refused ones`, rows.n === max + 1, rows);
await new Promise((r) => setTimeout(r, 300)); ok('the owner is told of the first ten of an hour, not of every one', alerts >= 1 && alerts <= 10, alerts);
await mf.dispose(); console.log('reportlimit', file.split('/').pop(), max, bad ? 'FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
