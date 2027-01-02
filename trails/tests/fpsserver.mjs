import { Miniflare } from 'miniflare'; import fs from 'node:fs';
// fpsserver.mjs <server file> <site> keep|drop: a hiker's leaderboard row keeps stats.fps (the average frames a second, for the owner's dashboard), and the public list does not give it away.
// Runs the very file that goes live, here, with miniflare (its own empty database); nothing is sent anywhere. `drop` = a server from before 2027-01-02, which must leave the number out.
// Used: the live code of the four servers before and after the change (see design.md, 2027-01-02). The showcase server also wants /home/claude/aishowcase/worker/schema.sql.
const [file, site, want] = process.argv.slice(2), code = fs.readFileSync(file, 'utf8'), room = code.includes('TrailRoom');
const mf = new Miniflare({ modules: [{ type: 'ESModule', path: '/w.js', contents: code }], modulesRoot: '/', compatibilityDate: '2026-06-01', bindings: { SALT: 'x', ADMIN_KEY: 'goodkey', NTFY_TOPIC: 't', SITE_URL: 'https://x/' }, d1Databases: { DB: 'x' },
  ...(room ? { durableObjects: { TRAIL: { className: 'TrailRoom', useSQLite: true } }, serviceBindings: { SHOWCASE: async () => new (await import('miniflare')).Response('{}') } } : {}), outboundService: async () => new (await import('miniflare')).Response('{}') });
const db = await mf.getD1Database('DB');
if (!room) for (const s of fs.readFileSync('/home/claude/aishowcase/worker/schema.sql', 'utf8').replace(/--.*$/gm, '').split(';').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) await db.prepare(s).run();
const ask = async (p, b) => { const r = await mf.dispatchFetch('http://x' + p, { method: b ? 'POST' : 'GET', body: b ? JSON.stringify(b) : undefined, headers: { 'CF-Connecting-IP': '1.1.1.1', 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/159', Origin: 'https://tonyispht.github.io' } }); return [r.status, await r.text()]; };
let bad = 0; const ok = (n, good, seen) => { console.log(good ? 'ok  ' : 'FAIL', n, good ? '' : JSON.stringify(seen).slice(0, 300)); if (!good) bad++; };
const hiker = (cid, name, stats) => ({ site, visitor: 'visitor-' + cid, cid, name, mile: 120.5, days: 9, hrs: 216, mode: 'challenge', route: 'nobo', type: 'hiker', finished: false, stats });
const row = async (cid) => { const r = await db.prepare('SELECT name, mile, stats FROM gp_board WHERE cid=?').bind(cid).first(); return r && { ...r, stats: JSON.parse(r.stats) }; };
const a = await ask('/api/board', hiker('cid-with-frames-01', 'Maple', { hiked: 125, up: 1000, falls: 2, fps: 57.3, junk: 9 })), A = await row('cid-with-frames-01');
ok('a row with frames a second is taken', a[0] === 200 && !!A && A.name === 'Maple' && A.stats.hiked === 125 && A.stats.falls === 2, [a, A]);
ok(want === 'keep' ? 'the number is kept: 57.3' : 'a server from before leaves the number out', want === 'keep' ? A?.stats.fps === 57.3 : !!A && !('fps' in A.stats), A);
ok('anything else unknown is still left out', !!A && !('junk' in A.stats), A);
const b = await ask('/api/board', hiker('cid-older-game-002', 'Fern', { hiked: 130, up: 50 })), B = await row('cid-older-game-002');
ok('a row from an older game (no number) is taken as before', b[0] === 200 && !!B && B.stats.hiked === 130 && !('fps' in B.stats), [b, B]);
const c = await ask('/api/board', hiker('cid-odd-number-003', 'Birch', { hiked: 130, fps: 'lots' })), C = await row('cid-odd-number-003'); ok('a number that is no number is left out', c[0] === 200 && !!C && !('fps' in C.stats), [c, C]);
const d = await ask('/api/board', hiker('cid-with-frames-01', 'Maple', { hiked: 126, up: 1000, falls: 2, fps: 1e9 })), D = await row('cid-with-frames-01'); ok('an update of the same hiker, and a silly number is capped', d[0] === 200 && D.stats.hiked === 126 && (want === 'keep' ? D.stats.fps === 1e6 : !('fps' in D.stats)), [d, D]);
const list = await ask(`/api/board?site=${site}`); ok('the public leaderboard lists them', list[0] === 200 && list[1].includes('Maple') && list[1].includes('Fern'), list);
ok('and does not give the number away', !/fps/i.test(list[1]), list[1].slice(0, 300));
await mf.dispose(); console.log('fpsserver', file.split('/').pop(), site, want, bad ? 'FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
