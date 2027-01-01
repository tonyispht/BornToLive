import { Miniflare } from 'miniflare'; import { readFileSync as rd, existsSync } from 'fs';
// the four trail servers with the owner's flight: run each for real, with a made-up owner key
const R = { AppalachianTrail: 'at', PCT: 'pct', CDT: 'cdt', FloridaTrail: 'ft' };
for (const r in R) {
  const d = `/home/claude/${r}/worker/`, modules = ['trail.js', 'stats.js'].filter((f) => existsSync(d + f)).map((f) => ({ type: 'ESModule', path: f, contents: rd(d + f, 'utf8') }));
  const mf = new Miniflare({ workers: [{ name: 'room', modules, modulesRoot: '/', compatibilityDate: '2026-06-01', durableObjects: { TRAIL: { className: 'TrailRoom', useSQLite: true } }, serviceBindings: { SHOWCASE: 'show' }, d1Databases: { DB: 'x' } }, { name: 'show', modules: true, script: `export default { async fetch(q) { const a = q.headers.get('Authorization') || ''; return new Response('{}', { status: a.includes('good') ? 200 : 401 }); } }` }] });
  const open = async () => { const q = await mf.dispatchFetch('http://x/room', { headers: { Upgrade: 'websocket', Origin: 'https://tonyispht.github.io' } }); const ws = q.webSocket; if (!ws) throw Error(r + ' no socket ' + q.status); ws.accept(); const got = []; ws.addEventListener('message', (e) => got.push(JSON.parse(e.data))); return { got, say: (m) => ws.send(JSON.stringify(m)), ws }; }, nap = (ms) => new Promise((k) => setTimeout(k, ms));
  const a = await open(), b = await open(), c = await open(), e = await open();
  a.say({ t: 'hi', v: 2, name: 'Maple', look: { sex: 'f' }, s: 5000, d: 1, g: '' }); await nap(300);
  b.say({ t: 'hi', v: 2, b: 'eagle', k: 'goodkey', fl: 1, name: 'Hypno', look: { sex: 'm', size: 0.5 }, s: 5010, o: 3, y: 1 }); await nap(500); b.say({ t: 'p', s: 5020, d: 1, v: 2.5, st: 5, o: 12, y: 1.2 }); await nap(400);
  const row = a.got.filter((m) => m.t === 'p').flatMap((m) => m.p).filter((p) => p[7] === 'eagle').pop(); a.say({ t: 'need', id: row?.[0] }); await nap(300); const look = a.got.find((m) => m.t === 'l');
  c.say({ t: 'hi', v: 2, b: 'eagle', k: 'badkeyy', fl: 1, name: 'Hypno', look: {}, s: 5010, o: 3, y: 1 }); await nap(400); e.say({ t: 'hi', v: 2, b: 'eagle', k: 'goodkey', s: 5030, o: 1, y: 0 }); await nap(400);
  const plain = a.got.filter((m) => m.t === 'p').flatMap((m) => m.p).filter((p) => p[7] === 'eagle' && p[0] !== row?.[0]).pop();
  b.ws.close(); await nap(400); console.log(r, 'flyer', JSON.stringify(row), 'look', JSON.stringify(look?.look), '| wrong key:', JSON.stringify(c.got), '| plain eagle:', JSON.stringify(plain), '| gone:', a.got.some((m) => m.t === 'x')); await mf.dispose();
}
