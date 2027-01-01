import { Miniflare } from 'miniflare'; import fs from 'node:fs'; import { fix } from './ready.mjs';
// cutoff.mjs: the first request dies while the tables are being prepared; the dashboard must still open for the next ones. Old code against fixed code.
const H = '/home/claude/', rd = (f) => fs.readFileSync(f, 'utf8');
const entry = (m) => `import W, * as all from './${m}'; export const TrailRoom = all.TrailRoom || class {}; let cut = false;
const slow = (env, ms) => ({ ...env, DB: { prepare: (s) => env.DB.prepare(s), batch: async (l) => { await env.SLOW.fetch('http://s/' + ms); return env.DB.batch(l); } } });
export default { async fetch(q, env, ctx) { if (q.headers.get('x-cut')) { W.fetch(new Request(q), slow(env, 3000), { waitUntil() {}, passThroughOnException() {} }).catch(() => {}); await env.SLOW.fetch('http://s/200'); return new Response('cut'); } return W.fetch(q, slow(env, 1), ctx); } };`;
const run = async (name, files, main, paths) => {
  const mods = [{ type: 'ESModule', path: '/w/entry.js', contents: entry(main) }, ...files.map(([p, c]) => ({ type: 'ESModule', path: '/w/' + p, contents: c }))];
  const mf = new Miniflare({ log: undefined, workers: [{ name: 'w', modules: mods, modulesRoot: '/', compatibilityDate: '2026-06-01', durableObjects: main === 'trail.js' ? { TRAIL: { className: 'TrailRoom', useSQLite: true } } : {}, serviceBindings: { SHOWCASE: 'show', SLOW: 'slow' }, bindings: { SALT: 'x', IP_SALT: 'x', ADMIN_KEY: 'goodkey', ADMIN_TOKEN: 'goodkey' }, d1Databases: { DB: 'x' } },
    { name: 'slow', modules: true, script: 'export default { async fetch(q) { await new Promise((k) => setTimeout(k, +new URL(q.url).pathname.slice(1))); return new Response("ok"); } }' },
    { name: 'show', modules: true, script: 'export default { fetch: () => new Response("{}") }' }] });
  const get = async (p, h = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await mf.dispatchFetch('http://x' + p, { signal: c.signal, headers: { Authorization: 'Bearer goodkey', Origin: 'https://tonyispht.github.io', 'CF-Connecting-IP': '1.2.3.4', ...h } }); const b = await r.text(); return r.status + (r.status > 299 ? ' ' + b.slice(0, 60) : ''); } catch (e) { return 'HANGS ' + String(e).slice(0, 40); } finally { clearTimeout(t); } };
  if (main === 'worker.js') { const db = await mf.getD1Database('DB', 'w'); for (const s of rd(H + 'aishowcase/worker/schema.sql').replace(/--.*$/gm, '').split(';').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean)) await db.prepare(s).run(); }
  await get(paths[0], { 'x-cut': '1' }); const out = []; for (const p of paths) out.push(await get(p)); console.log(name.padEnd(22), out.join(' | ')); await mf.dispose();
};
const P = ['/api/admin/dashboard?tz=360', '/api/admin/pulse?after=0', '/api/admin/reports', '/api/board'];
for (const fixed of [0, 1]) { const f = fixed ? (c) => fix(c)[0] : (c) => c, n = fixed ? 'fixed ' : 'before ';
  for (const r of ['PCT', 'CDT', 'FloridaTrail']) await run(n + r, [['trail.js', rd(`${H}${r}/worker/trail.js`)], ['stats.js', f(rd(`${H}${r}/worker/stats.js`))]], 'trail.js', P);
  await run(n + 'ai-showcase', [['worker.js', f(rd(H + 'aishowcase/worker/worker.js'))]], 'worker.js', ['/api/admin/dashboard?site=appalachian&tz=360', '/api/admin/pulse?site=appalachian&after=0', '/api/admin/reports?site=appalachian']);   if (fs.existsSync('live-pct.js')) { await run(n + 'LIVE PCT', [['trail.js', f(rd('live-pct.js'))]], 'trail.js', P); await run(n + 'LIVE showcase', [['worker.js', f(rd('live-show.js'))]], 'worker.js', ['/api/admin/dashboard?site=appalachian&tz=360', '/api/admin/pulse?site=appalachian&after=0', '/api/admin/reports?site=appalachian']); } }
