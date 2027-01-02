// Builds the preview of Born To Live with the long trails inside: node trails/build.mjs [path to the AppalachianTrail repo]. The PCT, CDT and FloridaTrail repos lie beside it
// LIVE=1 builds the real thing, Miles From Home as everybody plays it, into miles/; trails/deploy.mjs then puts its page into the four trail repos.
// The live game (index.html in the repo root) is only read, never written. The trail's code and pictures stay in their own repo.
import { createRequire } from 'node:module';
import { readFileSync as rd, writeFileSync as wr, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), root0 = resolve(process.argv[2] || join(root, '../AppalachianTrail')), LIVE = !!process.env.LIVE, DIR = LIVE ? 'miles' : 'preview', out = join(root, DIR), NOW = new Date().toISOString(), VER = `v${NOW.slice(0, 10).replaceAll('-', '.')}.${NOW.slice(11, 13)}${NOW.slice(14, 16)}`;
import { beauty, jungle } from './beauty.mjs';
import { walk, walkPage } from './walk.mjs';
import { smooth, LAMPS } from './smooth.mjs';
import { brush } from './brush.mjs';
import { wing } from './wing.mjs';
import { reel, reelCss } from './reel.mjs';
import { compass } from './compass.mjs';
import { bonk } from './bonk.mjs';
import { shades } from './shades.mjs';
import { movie, movieCss, moviePage } from './movie.mjs';
import { stream } from './stream.mjs';
const { build } = createRequire(join(root0, 'package.json'))('esbuild'); mkdirSync(out, { recursive: true });
const swap = (t, a, b) => { if (!(a instanceof RegExp ? a.test(t) : t.includes(a))) throw Error('The trail or the game changed, this is no longer there: ' + String(a).slice(0, 90)); return t.replace(a, typeof b === 'string' ? () => b : b); };

/* ---------- the trail engine, made to run inside the game ---------- */
const TRAILS = { at: ['AppalachianTrail', ['vista', 'hz'], { path: 'path.dat', nearHead: 'near.bin', near: 'near.dat', farHead: 'far.bin', far: 'far.dat', people: 'people.bin' }], pct: ['PCT', ['far', 'hz'], { path: 'path.dat', people: 'people.bin' }], cdt: ['CDT', ['far', 'hz'], { path: 'path.dat', people: 'people.bin' }],
  ft: ['FloridaTrail', [], { path: 'path.dat', nearHead: 'near.bin', near: 'near.dat', farHead: 'far.bin', far: 'far.dat', people: 'people.bin', habHead: 'hab.bin', farHab: 'farhab.dat' }] };
const ONLY = process.env.ONLY?.split(',');          // ONLY=at,pct builds just these (the others stay as they were built last)
const parts = []; for (const [ID, [repo, tileDirs, BL]] of Object.entries(TRAILS)) { const at = resolve(root0, '..', repo); if (ONLY && !ONLY.includes(ID)) { parts.push(rd(join(out, ID + '.js')), rd(join(out, ID + '.html'))); continue; }
for (const f of readdirSync(join(at, 'src')).filter((f) => f.endsWith('.js') && !LAMPS.includes(f) && f !== 'main.js')) if (/new THREE\.(Point|Spot)Light\(/.test(rd(join(at, 'src', f), 'utf8'))) throw Error(`${repo}/src/${f} brings a light of its own: add it to LAMPS in smooth.mjs, see src/steady.js`);
const b64 = (f) => rd(join(at, 'data', f)).toString('base64');
const blobs = 'export default ' + JSON.stringify(Object.fromEntries(Object.entries(BL).map(([k, f]) => [k, b64(f)])));
const tiles = tileDirs.map((d) => readdirSync(join(at, 'data', d)).map((f) => f.slice(0, -4)).join(' ')).join('|'), assets = JSON.parse(rd(join(at, 'offline.json'), 'utf8')).v;
const carry = (t) => swap(t, 'if (!out.hiker && !Object.keys(out.hikes).length)', "if (isObj(j.born) && isObj(j.born.s)) out.born = { n: text(String(j.born.n || '')).slice(0, 24), s: j.born.s };\n  if (!out.hiker && !Object.keys(out.hikes).length)");
const EDIT = {
  'main.js': (t) => {
    t = swap(t, "new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST })", 'window.__btl.renderer');
    t = swap(t, "import { Person } from './people/person.js';", "import { BornPerson as Person } from '@btl/born-person.js';\nimport { bornLook, bornStart, bornWeight } from '@btl/born-hike.js';\nimport '@btl/born-fly.js';\nimport '@btl/born-lean.js';");
    if (!LIVE) t = swap(t, /\|\| \(PREVIEW && localStorage\.getItem\((?:'\w+-hike-v1'|KEY \+ 'hike-v1')\)\) \|\| 'null'\);/, "|| 'null');");                 // a hike of its own, not a copy of the one in the trail game
    t = swap(t, '= startWeight(S.look); S.bwT', '= bornWeight(S, startWeight(S.look)); S.bwT');
    t = swap(t, "if (!S.look) S.look = defaultLook();\n  const spec", 'if (!S.mfh) { if (S.look) S.look0 = S.look; S.mfh = 1; } S.look = bornLook(S.look);\n  const spec');
    t = swap(t, "if (!TRAILER) wearHiker(S, HERE); S.look = modernise(S.look || defaultLook());", 'bornStart(S); if (!S.mfh) { if (S.look) S.look0 = S.look; S.mfh = 1; } S.look = bornLook(S.look);');
    t = swap(t, 'player.group.rotation.x = fall ? fall.roll : 0;', '');
    // the player's other characters come along (born-pals.js)
    t = swap(t, 'import ', "import { makePals } from '@btl/born-pals.js';\nimport ");
    t = swap(t, /trail\.moments\.people\(dt, .*< 45\);/, (m) => m + `
  { pals ||= makePals({ scene, D, groundH, dir, S: () => S, toast, standing: (x, z, r) => world.standing(x, z, r) }); const at = active?.fire && (mode === 'arrive' || mode === 'camp' || strolling()) ? active : null;
    pals.tick(dt, { on: started && mode !== 'title' && !TRAILER && !S.visit && !S.fest && !beastNow() && !watchNow() && !flight.air && !townWalk && !townScene && !bathSpot && !camp?.sleeping && !collapsing && !rescue && !clean, roam, camp: at, x: P.x, z: P.z, night: nightNow, rain: rainA }); }`);
    t = swap(t, 'let player = null,', 'let pals = null, player = null,');
    t = swap(t, 'for (const g of trail.moments.folk()) add(g);', 'for (const g of trail.moments.folk()) add(g); for (const g of pals?.folk() || []) add(g);');
    { const q = 'if (!beastNow() && !watchNow() && !roam) { {', k = t.includes(q) ? q : 'if (trail.moments.tapFriend(near)) return;'; t = swap(t, k, 'if (!clean && pals?.tap(near)) return; ' + k); }
    t = swap(t, 'if (third) player.update(dt, { swim:', 'if (third) player.update(dt, { fall, ko: collapsing ? 1 : 0, swim:');                                     // falls as in Born To Live
    t = swap(t, 'function creator(after, tab) {', 'function creator(after, tab) { return window.__btl.home();');                                                                       // the character is made in Born To Live
    // the last start ran out of graphics memory (src/lost.js): one level lower this time, and not back up for a week (AT-49)
    t = swap(t, "cfg.nextQ = ''; cfg.gfx = 2;", "{ let q = ''; try { q = localStorage.getItem('trails-gfx-lost'); if (q) localStorage.removeItem('trails-gfx-lost'); } catch { /* private window */ } if (q && cfg.autoQ && cfg.quality !== 'low') { cfg.tooMuch = { q: cfg.quality, t: Date.now() }; cfg.quality = cfg.quality === 'med' ? 'low' : 'med'; } }\ncfg.nextQ = ''; cfg.gfx = 2;");
    t = swap(t, 'window.__booted = true;\n  requestAnimationFrame((n) => { last = n; frame(n); });', 'window.__booted = true; Object.assign(window.__btl, { save, trail: { S: () => S, save, toast, temp: () => tempNow, quality: () => QNAME[cfg.quality] }, wake: () => audio.start() }); window.__btl.done();\n  requestAnimationFrame((n) => { last = n; frame(n); });');
    // the elevation map in the game's own colors
    t = swap(t, "g.fillStyle = 'rgba(10,18,13,.86)'", "g.fillStyle = 'rgba(22,22,24,.88)'"); t = swap(t, "'rgba(176,196,92,1)'); gr.addColorStop(1, 'rgba(74,108,52,.95)')", "'rgba(255,138,108,.95)'); gr.addColorStop(1, 'rgba(120,52,38,.75)')"); t = swap(t, "'#f0f4c4'", "'#ffd0c2'"); t = swap(t, "g.fillStyle = '#ff6a4a'; g.beginPath(); g.arc", "g.fillStyle = '#1c1c1f'; g.beginPath(); g.arc"); t = swap(t, '`600 ${fs}px system-ui`', '`600 ${fs}px Figtree, system-ui`');
    return t;
  },
  // a hike from scratch: what was packed at home is what there is
  'trailui.js': (t) => {
    t = swap(t, "import ", "import { bornPacked } from '@btl/born-hike.js';\nimport ");
    t = swap(t, "t.dog = dog && dog !== 'none' ? { kind: dog } : null; t.dogOut = false;", "t.dog = dog && dog !== 'none' ? { kind: dog } : null; t.dogOut = false; window.__btl.outfit?.(t);");
    t = swap(t, '<p id="su_warn" class="warn"></p>', '${bornPacked()}<p id="su_warn" class="warn"></p>');
    if (!t.includes('Sun umbrella')) t = swap(t, "      buy('🥾 Trekking poles', 90,", "      buy('☂️ Umbrella', 50, () => { st.gear.sun = { on: true, v: 'umbrella' }; outfitter('A silver umbrella. It clips to your pack strap, so your hands stay free.'); }, !Gear.has(st, 'sun'));\n      buy('🥾 Trekking poles', 90,"); else t = swap(t, 'Sun umbrella', 'Umbrella');
    return swap(t, "lockMode === 'challenge' ? 'Plan your real hike'", "lockMode === 'challenge' ? (window.__btl.start === 'scratch' ? 'Plan your hike from scratch' : 'Plan your real hike')");
  },
  'people/crowd.js': (t) => swap(t, "const s = typeof id === 'string' ?", "const s = typeof id === 'string' && id.startsWith('pal:') ? window.__btl.palSpec(id) : typeof id === 'string' ?"),
  'gearui.js': (t) => { t = swap(t, /onClose, msg(, mode)? \} = \{\}\) \{\n/, (m) => m + '  if (S.scratch && days === undefined) return bornPack(S, open, { onClose, msg });\n'); return swap(t, 'import ', "import { bornPack } from '@btl/born-hike.js';\nimport "); },
  // the umbrella (owner, 2026-12-30), on every trail: it keeps off the sun, as the PCT and CDT had it, and the rain
  'gear.js': (t) => { const item = "['sun', 'Clothes', 'Umbrella', 'Opens in rain and burning sun. Rain tires you less, and hot miles cost less water and energy.', [['umbrella', 'Silver umbrella', 8, 50], ['cheap', 'A regular umbrella', 14, 12]]],";
    if (t.includes("['sun', 'Clothes',")) return swap(t, /\['sun', 'Clothes', [^\n]*/, item); t = swap(t, "  ['warm', 'Clothes',", '  ' + item + "\n  ['warm', 'Clothes',"); return swap(t, "PACKLESS_OK = new Set(['filter', 'rain', 'warm', 'hat',", "PACKLESS_OK = new Set(['filter', 'rain', 'warm', 'hat', 'sun',"); },
  'supplies.js': (t) => { t = swap(t, "rain > 0.4 && tempF < 65 && G.lacks(S, 'rain')", "rain > 0.4 && tempF < 65 && G.lacks(S, 'rain') && !G.has(S, 'sun')"); return t.includes("G.has(S, 'sun') ? 0.6") ? t : swap(t, '(tempF > 75 ? 1.5 :', "(tempF > 75 ? (G.has(S, 'sun') ? 1.3 : 1.5) :"); },
  'util.js': (t) => { t = swap(t, "BASE = PREVIEW ? '../' : ''", 'BASE = window.__btl.base'); return ID === 'at' || LIVE ? t : swap(t, "KEYX = PREVIEW ? '-preview' : ''", "KEYX = '-btl'"); },
  // the page is this game's, the trail's files lie in their own folder
  'newver.js': (t) => LIVE ? swap(t, "fetch('sw.js?t='", "fetch(window.__btl.site + 'sw.js?t='").replace("fetch('news.json?t='", "fetch(window.__btl.site + 'news.json?t='").replaceAll("'./'", 'window.__btl.site') : t,
  'offline.js': (t) => { if (!LIVE) return t; if (!/import \{[^}]*\bBASE\b[^}]*\} from '\.\/util\.js'/.test(t)) t = swap(t, /import \{([^}]*)\} from '\.\/util\.js'/, (m, a) => `import { BASE, ${a.trim()} } from './util.js'`); t = swap(t, "fetch('offline.json')", "fetch(BASE + 'offline.json')"); return swap(t, "addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));", 'if (window.__bip) { ask = window.__bip; }'); },
  // linked devices follow the hiker they were linked for (moved.js)
  'link.js': (t) => LIVE ? swap(swap(t, 'const b = gather(false); if (!b) return null;', 'const b = gather(false); if (!b) return null; delete b.born;'), 'const L = get(KEY); return L?.k ? L : null; };', 'const L = get(KEY); return L?.k && window.__btl.linkMine() ? L : null; };') : t,
  // a file or code made here carries the character itself; a file opened from the menu on the trail also dresses whoever walks there (bring.js)
  'backup.js': (t) => { t = swap(t, "if (s.k) b.spirit = s; }", "if (s.k) b.spirit = s; } { const q = window.__btl?.me?.(); if (q) b.born = q; }"); t = carry(t);
    return swap(t, 'const done = { ...(get(\'trails-done\') || {}) };', "if (pick.hiker && (b.born || b.hiker)) set['mfh-wear'] = JSON.stringify({ born: b.born, look: b.hiker?.look, name: b.hiker?.name });\n  const done = { ...(get('trails-done') || {}) };"); },
  'myhiker.js': (t) => swap(t, 'export function wearHiker(S, here) {', 'export function wearHiker(S, here) { return false;'),
  'net.js': (t) => { t = swap(t, 'b, o, y, hm, dn], near) =>', 'b, o, y, hm, dn, fl], near) =>'); t = swap(t, 'dn: !!dn, at:', 'dn: !!dn, fl: !!fl, at:'); return swap(t, 'o: m.o, y: m.y });', 'o: m.o, y: m.y, ...(m.fl ? { fl: 1, look: trim(m.look) } : {}) });'); },
  'others.js': (t) => { t = swap(t, "import * as THREE from 'three';", "import * as THREE from 'three';\nimport { makeFlyers } from '@btl/born-flyers.js';"); t = swap(t, "q.kind !== 'beast' && Math.abs(", "q.kind !== 'beast' && q.kind !== 'flyer' && Math.abs("); t = swap(t, 'ids = new Set([...near,', 'ids = new Set([...near,'); t = swap(t, '  return {\n    spots:', '  const flyers = makeFlyers({ scene, groundH, drawnH, camera, label });\n  return {\n    flyers, spots:'); return swap(t, /tick\(dt, list, you, night\) \{\n/, "tick(dt, list, you, night) {\n      flyers.tick(dt, list.filter((q) => q.kind === 'flyer'), you, spot);\n"); },
  'flight.js': (t) => swap(t, 'const FLY = {', 'const FLY = { person: { v: 15, top: 92, turn: 1.15, glide: 0.95 },'),
  'hikers.js': (t) => {
    t = swap(t, "(isDonor() && KINDS[k].g === 'bird')", "(isDonor() && KINDS[k].g === 'bird' && !KINDS[k].me)");                                // flying as yourself is the developer's; donors keep every bird
    t = swap(t, "Object.entries(KINDS).filter(([, q]) => q.g === 'bird').map(([k, q])", "Object.entries(KINDS).filter(([, q]) => q.g === 'bird' && !q.me).map(([k, q])");
    t = swap(t, '{ b: S().visit.beast, name: S().name || \'Hiker\', look: null,', "{ b: S().visit.beast === 'person' ? 'eagle' : S().visit.beast, fl: S().visit.beast === 'person' ? 1 : 0, name: S().name || 'Hiker', look: S().visit.beast === 'person' ? S().look : null,");      // who has an older game sees an eagle; everyone else the flying hiker (born-flyers.js)
    return swap(t, 'if (p.b) { r.push({', "if (p.b && p.fl && Math.abs(p.s - S().s) < 3000 && !p.look && (asked.get(p.id) || 0) < Date.now() - 8000) { asked.set(p.id, Date.now()); N.askLook(p.id); } if (p.b && p.fl && p.look) { r.push({ id: 'p:' + p.id, kind: 'flyer', name: p.name, sub: '', s: p.s, d: 1, o: p.o, y: p.y, v: p.v, look: p.look, p }); continue; } if (p.b) { r.push({");
  }
};
for (const B of [beauty(swap), jungle(swap, ID), walk(swap), smooth(swap), brush(swap), stream(swap), wing(swap), reel(swap), compass(swap), movie(swap, ID), bonk(swap), shades(swap)]) { for (const k in B) { const f = EDIT[k]; EDIT[k] = f ? (t) => B[k](f(t)) : B[k]; } }
const met = new Set();          // the files whose edits were really made
const plug = { name: 'born-to-live', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: join(here, 'src/three-shim.cjs') }));
  b.onResolve({ filter: /^@at\// }, (a) => ({ path: join(at, 'src', a.path.slice(4)) })); b.onResolve({ filter: /^@btl\// }, (a) => ({ path: join(here, 'src', a.path.slice(5)) }));
  b.onLoad({ filter: /data[\\/]blobs\.js$/ }, () => ({ contents: blobs, loader: 'js' })); b.onResolve({ filter: /data\/blobs\.js$/ }, () => ({ path: join(at, 'data/blobs.js') }));
  b.onLoad({ filter: new RegExp(repo + '[\\\\/]src[\\\\/](people[\\\\/])?[a-z]+\\.js$') }, (a) => { const k = a.path.split(/[\\/]src[\\/]/).pop().replace(/\\/g, '/'), f = EDIT[k]; if (f) met.add(k); return f ? { contents: f(rd(a.path, 'utf8')), loader: 'js' } : undefined; });
} };
const made = await build({ entryPoints: [join(at, 'src/main.js')], bundle: true, minify: !process.env.DEV, format: 'iife', write: false, loader: { '.json': 'json' }, legalComments: 'none', plugins: [plug], define: { __PREVIEW__: LIVE ? 'false' : '"btl"', __OWN__: '[]', __ASSETS__: JSON.stringify(assets), __TILES__: JSON.stringify(tiles) } });
for (const k of ['main.js', 'world.js', 'util.js', 'materials.js', 'build.js']) if (!met.has(k)) throw Error(`${repo}: the edits to ${k} were not made. Is the folder called exactly ${repo}?`);
const js = made.outputFiles[0].text; wr(join(out, ID + '.js'), js);
let page = rd(join(at, 'src/page.html'), 'utf8'); if (existsSync(join(at, 'src/trail/page.json'))) { const T = JSON.parse(rd(join(at, 'src/trail/page.json'), 'utf8')); page = page.replace(/%(NAME|SHORT|TITLE|SOUTH|NORTH|TOTAL|HARD|BLURB|CREDITS|DESC)%/g, (_, k) => T[k]); }
page = page.replaceAll('%ICONS%', '').replaceAll('%VERSION%', LIVE ? VER : 'preview').replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<link[^>]*>/g, '');
page = moviePage(swap, walkPage(swap, page)); page = swap(page, '<div class="opt"><span>Time of day', '<div class="opt"><span>Rain clothes</span><select id="rainSel"><option value="auto">On when it rains</option><option value="on">Always on</option><option value="off">Stay in the pack</option></select></div>\n      <div class="opt"><span>Which one</span><select id="rainWhat"><option value="jacket">Rain jacket</option><option value="poncho">Poncho</option><option value="bags">Trash bag</option></select></div>\n      <div class="opt"><span>Its color</span><select id="rainCol"></select></div>\n      <div class="opt"><span>Umbrella</span><select id="umbSel"><option value="auto">Up in rain and hot sun</option><option value="on">Always up</option><option value="off">Stay in the pack</option></select></div>\n      <div class="opt"><span>Carried</span><select id="umbHow"><option value="pack">Clipped to the pack</option><option value="hand">In my hand</option></select></div>\n      <div class="opt"><span>Umbrella color</span><select id="umbCol"></select></div>\n      <div class="opt"><span>Time of day'); page = swap(page, '<button id="lunchMenu">', '<button id="btlTrails"><i>🧭</i>Switch trail</button>\n      <button id="btlPals"><i>🧑‍🤝‍🧑</i>Friends</button>\n      <button id="btlGo"><i>🏠</i>Go home</button>\n      <button id="lunchMenu">');
page = swap(page, '<button class="mX" data-close', '<button id="btlHikers" type="button">\u2190 My hikers</button><button class="mX" data-close');      // back to the character screen (owner, 2026-12-29)
page = page.replace('</body>', `<style>${rd(join(here, 'src/trail.css'), 'utf8')}${reelCss}${movieCss}</style></body>`); wr(join(out, ID + '.html'), page); parts.push(js, page); console.log(ID, (js.length / 1e6).toFixed(1) + ' MB'); }

/* ---------- the game's own page, with a way in ---------- */
let game = rd(join(root, 'index.html'), 'utf8');
game = swap(game, 'if(Act.w>0) Act.wear(this.M,dt);', 'if(Act.w>0) Act.wear(this.M,dt); if(window.__btl?.wear) __btl.wear(this.M,dt);');
game = swap(game, "const pub=location.hostname==='tonyispht.github.io'||window.__visits; if(!pub) return;", 'return;');       // a preview is nobody's visit
game = swap(game, '<meta charset="utf-8">', '<meta charset="utf-8">\n' + (LIVE ? `<base href="/BornToLive/">\n<meta name="game-version" content="${VER}">\n<!--SITE-->\n<script>window.__mfhLive=1;addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__bip=e});</script>` : '<base href="../">\n<meta name="robots" content="noindex">') + (LIVE ? '\n<script>' + rd(join(here, 'src/pane.js'), 'utf8') + '</script>' : '') + '\n<script>' + rd(join(here, 'src/early.js'), 'utf8') + '</script>');
// a two-colored jacket from the trail games keeps its second color (moved.js puts it in topC2)
game = swap(game, "u.uAmt.value=S[n+'Amt']; if(c==='shoes'", "u.uAmt.value=S[n+'Amt']; if(g.e.rag) u.uRg.value.set(S[n+'Amt']>.05&&S[n+'C2']&&S[n+'C2']!==DEF[n+'C2']?S[n+'C2']:g.e.rag); if(c==='shoes'");
game = swap(game, "' and their life?'", "', their life and all their hikes?'");
game = swap(game, '<title>Born To Live</title>', LIVE ? '<title>Born To Live</title>' : '<title>Born To Live (trails preview)</title>');
// the light version of body and clothes serves on the trail too (born-lean.js says from how far)
game = swap(game, 'if(!World.on||!sm.lite||!k()) return;', 'if(!(World.on||window.__btl?.on)||!sm.lite||!k()) return;'); game = swap(game, 'o.onBeforeRender=on(()=>Cam.d>6);', 'o.onBeforeRender=on(()=>window.__btl?.on?__btl.far>__btl.liteAt:Cam.d>6);');
// hiker files and codes of the trail games are welcome wherever a character file is (bring.js; the reader is a file of its own, fetched when needed)
game = swap(game, "window.__app={VERSION,", "window.__app={DEF,migrate,VERSION,"); game = swap(game, "read(t){ t=(t||'').trim();", "read(t){ t=(t||'').trim(); { const q=window.__btl?.trailFile?.(t); if(q) return q; }"); game = swap(game, "ld.onclick=()=>{ try{ const o=", "ld.onclick=()=>{ try{ { const q=__btl.trailFile(ta.value.trim()); if(q) return __btl.fromFile(q); } const o="); game = swap(game, "got(c){ ", "got(c){ if(c.trail) return __btl.fromFile(c); ");
{ const r = await build({ entryPoints: [join(here, 'src/files.js')], bundle: true, minify: true, format: 'iife', write: false, loader: { '.json': 'json' }, legalComments: 'none', define: { __PREVIEW__: 'false', __OWN__: '[]', __ASSETS__: '""', __TILES__: '""' }, plugins: [{ name: 'reader', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: join(here, 'src/three-shim.cjs') })); b.onResolve({ filter: /^@at\// }, (a) => ({ path: join(root0, 'src', a.path.slice(4)) })); b.onLoad({ filter: /AppalachianTrail[\\/]src[\\/]backup\.js$/ }, (a) => { const t = rd(a.path, 'utf8'); return { contents: swap(t, 'if (!out.hiker && !Object.keys(out.hikes).length)', "if (isObj(j.born) && isObj(j.born.s)) out.born = { n: text(String(j.born.n || '')).slice(0, 24), s: j.born.s };\n  if (!out.hiker && !Object.keys(out.hikes).length)"), loader: 'js' }; }); } }] }); wr(join(out, 'files.js'), r.outputFiles[0].text); }
// two shops of their own on the shopping floor, for everything a hiker needs. Their shelves are the trail's own gear list
game = swap(game, "depot:['Quick Post','market','post'],", "depot:['Quick Post','market','post'],outfit:['Long Trail Outfitters','market','outfit'],resupply:['The Resupply','market','resupply'],");
game = swap(game, "const Look={\n", "const Look={\n  outfit:[[C_.pin,1],[C_.gn.map(q=>q*.75),14],[1,.86,.62],1.1,[1,.62,.2]], resupply:[[C_.te,13],[C_.pin,14],[1,.90,.70],1.15,[.6,1,.35]],\n");
game = swap(game, "const Fit={\n", rd(join(here, 'src/shops.js'), 'utf8') + "const Fit={\n  ...TrailFit,\n");
game = swap(game, "K:{town:'btl.town',jungle:'btl.jungle',camp:'btl.camp'}", "K:{town:'btl.town',jungle:'btl.jungle',camp:'btl.camp',hike:'btl.hike',at:'at-hike-v1-btl',shots:'at-hike-photos-btl',pct:'pct-hike-v1-btl',pctp:'pct-hike-photos-btl',cdt:'cdt-hike-v1-btl',cdtp:'cdt-hike-photos-btl',ft:'ft-hike-v1-btl',ftp:'ft-hike-photos-btl'}");      // hikes and gear belong to the character, like the rest of their life
if (LIVE) game = game.replace(/-hike-(v1|photos)-btl/g, '-hike-$1');
game = swap(game, "Everyone who walks into the jungle needs a name.", 'Every hiker needs a name.'); game = swap(game, "'Go to the lounge':'Begin adventure'", "'Go to the lounge':'Ready to go'");
game = swap(game, "['Save them here','The bookmark keeps this character. Every saved character lives a life of their own.','#bSave']", "['Your hikers','The bookmark keeps this hiker and shows everybody you have made. Each one lives a life of their own.','#bSave']");
game = swap(game, "['Ready?','This takes you into the world, and later back to where you left off.','#go']", "['Ready?','This takes you to the trails, and later back to where you left off.','#goTrail']");
// the studio's soft shadows are made for its spotlights. On the trail the sun needs three.js's own: keep those, host.js puts them back before a trail starts
game = swap(game, "{ const C=THREE.ShaderChunk, a=C.shadowmap_pars_fragment,", "{ window.__sunShade={shadowmap_pars_fragment:THREE.ShaderChunk.shadowmap_pars_fragment,lights_fragment_begin:THREE.ShaderChunk.lights_fragment_begin}; const C=THREE.ShaderChunk, a=C.shadowmap_pars_fragment,");
// the rent goes in its own place, not into the round badge for new messages, which is added after it
game = swap(game, 'h.lastChild.textContent=d; h.lastChild.hidden=!d;', "{ const e=h.querySelector('em'); e.textContent=d; e.hidden=!d; }");
// at home the arrows walk as well, like W A S D: a direction pad sends arrows (owner, on his Steam Deck, 2027-01-01). Q and E turn the view there; in the creator the arrows still turn the hiker
game = swap(game, "W=Move.keys, upd=()=>{ const x=D.has('KeyD')-D.has('KeyA'), y=D.has('KeyS')-D.has('KeyW'),", "W=Move.keys, H=(a,b)=>D.has(a)||D.has(b)?1:0, upd=()=>{ const c=World.on&&!Fly.on&&!Prefs.get('wasd')?0:1, x=c*(H('KeyD','ArrowRight')-H('KeyA','ArrowLeft')), y=c*(H('KeyS','ArrowDown')-H('KeyW','ArrowUp')),"); game = swap(game, "!/^(Key[WASD]|Shift(Left|Right))$/.test(e.code)", "!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)");
game = swap(game, "if(k==='ArrowLeft') Cam.t.th-=.2; else if(k==='ArrowRight') Cam.t.th+=.2;", "if(World.on?e.code==='KeyQ':k==='ArrowLeft') Cam.t.th-=.2; else if(World.on?e.code==='KeyE':k==='ArrowRight') Cam.t.th+=.2; else if(World.on&&/^(Arrow|Key[WASD])/.test(e.code)){ if(Prefs.get('wasd')||Fly.on) return; const q={KeyA:1,ArrowLeft:1,KeyD:2,ArrowRight:2,KeyW:3,ArrowUp:3}[e.code]; if(q===1) Cam.t.th-=.2; else if(q===2) Cam.t.th+=.2; else Cam.t.ph=clamp(Cam.t.ph+(q===3?.1:-.1),-.32,1.1); }");
// and in the air: forward held on keys or a direction pad flies off, not only a full push of the stick
game = swap(game, "own&&own.m>.84&&own.f>.55){ if((this.held+=dt)>.16) this.dash(own.a); }", "own&&own.m>(Move.keys.mag>.1?.5:.84)&&own.f>.55){ if((this.held+=dt)>(Move.keys.mag>.1?.45:.16)) this.dash(own.a); }"); game = swap(game, "k?'Shift and W to fly off, W A S D to drift'", "k?'Hold W to fly off, a tap only drifts'");
// into a tree, flying or flat out (hometree.js)
game = swap(game, "let nx=p.x+v.x*dt, nz=p.z+v.z*dt, ny=W.gy+v.y*dt;", "if(this.state==='fly'&&this.alt<15&&Math.hypot(v.x,v.z)>4&&!window.__btl?.bird?.kind&&__btl.tree?.hit(p.x,p.z,v.x*dt,v.z*dt,.40)) __btl.tree.knock(this); let nx=p.x+v.x*dt, nz=p.z+v.z*dt, ny=W.gy+v.y*dt;");
game = swap(game, "else if(this.state==='out'){ resp=.35;", "else if(this.state==='out'&&this.bonk){ resp=.6; tx=v.x; tz=v.z; v.y=Math.max(-40,v.y-9.8*dt); ty=v.y; if(this.alt<.12){ this.bonk=0; this.out=0; if(!this.firm()){ this.state='fly'; this.t=2; } else { this.touch(); __btl.tree.lie(); return; } } } else if(this.state==='out'){ resp=.35;");
game = swap(game, "if(go>0&&!Fly.on&&!Camp.seat&&!Lounge.seat) this.walk(", "if(go>0&&!Fly.on&&M.p&&M.sp>.5&&!Act.on&&!Camp.seat&&!Lounge.seat&&!window.__btl?.bird?.kind&&window.__btl?.tree?.hit(p.x,p.z,Math.sin(M.face)*go,Math.cos(M.face)*go,.30)) __btl.tree.lie(1); else if(go>0&&!Fly.on&&!Camp.seat&&!Lounge.seat) this.walk(");
game = swap(game, 'this.on=true; this.state=\'up\'; this.t=0;', 'this.on=true; this.bonk=0; this.state=\'up\'; this.t=0;');
// let go and the flyer stops and hovers right there, at that height (owner, 2027-01-01). Go (or H) still flies on by itself; birds go on gliding
game = swap(game, "const go=this.go&&this.state==='fly';", "if(this.go&&this.state==='fly'&&!q?.F&&!window.__btl?.bird?.kind){ if(this.bst||this.cruise||this.up||this.dn||[Move.stick,Move.pad,Move.keys].some(p=>p.mag>.06)) this.loose=0; else if((this.loose=(this.loose||0)+dt)>.25){ this.go=this.loose=0; this.keys_(); } } const go=this.go&&this.state==='fly';");
game = swap(game, "else if(this.state==='fly') this.dash(); },\n  boost(v)", "else if(this.state==='fly'){ this.dash(); this.cruise=1; } },\n  boost(v)"); game = swap(game, 'this.go=1; this.hd=a;', 'this.go=1; this.cruise=this.loose=0; this.hd=a;');
game = swap(game, "if(this.state!=='out') v.y+=(ty-v.y)*e;", "if(this.state!=='out') v.y+=(ty-v.y)*(this.state==='fly'&&!go&&!q&&!this.up&&!this.dn?1-Math.exp(-dt*9):e);");
game = swap(game, "(k?'You fly forward by yourself. A and D turn, W climbs, S dives':'You fly forward by yourself. The stick only steers: left, right, up, down')", "(k?'W climbs, S dives, A and D turn. Let go and you hover. Go flies on by itself':'The stick steers: left, right, up, down. Let go and you hover. Go flies on by itself')");
// a walking stick that the player moved (ui.js) answers around its new place
game = swap(game, /zone:e=>(\(Prefs\.get\('side'\).*this\.pad\.band\(\)),\n/, (m, a) => `zone:e=>window.__btl?.ui?.near?.(e)??(${a}),\n`);
// the camera turns with the walker and the flyer, with a switch in the settings (owner, 2026-12-29; ui.js has the rule)
{ let n = 0; game = game.replace(/M\.p&&performance\.now\(\)-\(((?:this|W)\.drag)\|\|0\)>(1[46]00)\)\{/g, (m, d, w) => (n++, `__btl.turn.want(M.p,${d},${w})){`)); if (n !== 4) throw Error('home camera: ' + n + ' places instead of 4');
  n = 0; game = game.replace(/Math\.sin\(([ea])\)\*Math\.min\(1,Math\.abs\(\1\)\*2\)\*dt\*\.[79]5\*(M\.m|m);/g, (m, e, k) => (n++, `__btl.turn.step(${e},dt,${k},M.p);`)); if (n !== 4) throw Error('home camera steps: ' + n + ' instead of 4'); }
game = swap(game, 'if(free>850){ /* straight in behind', 'if(free>850&&__btl.turn.on){ /* straight in behind'); game = swap(game, 'else if(q&&free>1300){', 'else if(q&&free>1300&&__btl.turn.on){');
game = swap(game, 'ui:1,metric:0}', 'ui:1,metric:0,turn:1,wasd:1}'); game = swap(game, "pick('Walk with',", "sw('Camera turns with you','Walking and flying. Off, it turns only when you turn it',!!this.get('turn'),q=>this.set('turn',q?1:0)); sw('Keys and direction pad walk','W A S D, the arrows and a controller\\'s direction pad. Off, they turn the camera',!!this.get('wasd'),q=>this.set('wasd',q?1:0)); pick('Walk with',");
// panels, rails and light strips along the halls stop at every door instead of running across it (owner, 2026-12-30)
{ const i = game.indexOf('const Halls={'), j = game.indexOf('const Work={', i); if (i < 0 || j < 0) throw Error('halls'); let h = game.slice(i, j), n = 0;
  h = h.replace(/g\.box\((s\*\(w-\.\d+\)),([\d.]+|h),L\/2,([\d.]+),([\d.]+),L-\.\d,/g, (m, x, y, a, b) => (n++, `Deep.rail(g,${x},${y},L,${a},${b},Z,`)); if (n !== 7) throw Error('hall rails: ' + n);
  game = game.slice(0, i) + "Deep.rail=function(g,x,y,L,a,h,Z,...m){ const o=Floors[this.f].home?.69:1.03, D=y<2.1?[...Z].sort((p,q)=>p-q):[]; let z=.1; for(const c of [...D,L-.1+o]){ const e=Math.min(c-o,L-.1); if(e-z>.03) g.box(x,y,(z+e)/2,a,h,e-z,...m); z=c+o; } };\n" + h + game.slice(j); }
// Back at home leads to the hikers, not to the creator (owner, 2026-12-30)
game = swap(game, "$('#aBack').onclick=()=>World.leave();", "$('#aBack').onclick=async()=>{ if(World.busy||!World.on) return; await World.leave(); await __btl.keep(); __btl.lineup(); };");
game = swap(game, "$('#veilT').textContent='Back to the studio'", "$('#veilT').textContent='Back to your hikers'");
// five hikers around the fire (owner, 2026-12-30). Nobody who is there already is lost: only the button that makes one more says no
game = swap(game, "if(L.length>=24){ UI.toast('24 characters is the most. Delete one first'); return null; }", "if(L.length>=(fresh===false?24:5)){ UI.toast('Five hikers fit around the fire. Delete one first'); return null; }");
// a look at the pet instead of the bust (owner, 2026-12-29)
game = swap(game, "['full','Full'],['bust','Bust'],['face','Face'],['hand','Hand'],['feet','Feet'],['back','Back']]", "['full','Full'],['face','Face'],['hand','Hand'],['feet','Feet'],['back','Back'],['pet','Pet']]");
game = swap(game, "const on=UI.tab==='pet'&&", "const on=(UI.tab==='pet'||Cam.view==='pet')&&");
// the shops sell what any of the four trails asks for: the CDT's list has it all (umbrella, ice axe, bear spray)
const G = await build({ entryPoints: [resolve(root0, '../CDT/src/gear.js')], bundle: true, format: 'esm', write: false, define: { __PREVIEW__: 'true', __ASSETS__: '""' } }).then((r) => import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')));
const kit = (k) => { const s = { food: 0, water: 0 }; G.preset(s, k); return G.ITEMS.filter((i) => s.gear[i.id].on).map((i) => [i.id, s.gear[i.id].v]); };
const gear = { items: G.ITEMS, notes: Object.fromEntries(Object.entries(G.PICKS).map(([k, p]) => [k, p.note])), pics: Object.keys(G.PICKS), pocket: [...G.PACKLESS_OK], caps: G.CAPS, bottle: G.BOTTLE.cost, kits: { budget: kit('budget'), standard: kit('standard') } };
// the birds of the trails at home too (owner, 2026-12-31): homebird.js flies them, this file has their bodies. It leaves the trail's haze out: home has light and mist of its own
{ const r = await build({ entryPoints: [join(here, 'src/homebirds.js')], bundle: true, minify: !process.env.DEV, format: 'iife', write: false, legalComments: 'none', plugins: [{ name: 'birds', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: join(here, 'src/three-shim.cjs') })); b.onResolve({ filter: /^@at\// }, (a) => ({ path: join(root0, 'src', a.path.slice(4)) })); b.onResolve({ filter: /^\.\/sky\.js$/ }, () => ({ path: 'sky', namespace: 'clear' })); b.onLoad({ filter: /.*/, namespace: 'clear' }, () => ({ contents: 'export const atmo = (m) => m;', loader: 'js' })); } }] }); const js = r.outputFiles[0].text; wr(join(out, 'homebirds.js'), js); parts.push(js); }
const stamp = parts.reduce((h, x) => h.update(x), createHash('sha256')).digest('hex').slice(0, 10), i = game.lastIndexOf('</body>');
game = game.slice(0, i) + `<script>window.__trailV='${stamp}'; window.__trailDir='${DIR}/'; window.__trailBase='../AppalachianTrail/';window.__trailGear=${JSON.stringify(gear)};</script>\n<script>${rd(join(here, 'src/host.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/lost.js'), 'utf8')}</script>\n<script>${LIVE ? rd(join(here, 'src/home.js'), 'utf8').replaceAll('-hike-v1-btl', '-hike-v1') : rd(join(here, 'src/home.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/fund.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/moved.js'), 'utf8')}</script>\n<script>${LIVE ? rd(join(here, 'src/bring.js'), 'utf8') : rd(join(here, 'src/bring.js'), 'utf8').replaceAll("'-hike-v1'", "'-hike-v1-btl'")}</script>\n<script>${rd(join(here, 'src/pals.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/lineup.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/homebird.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/hometree.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/pad.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/ui.js'), 'utf8')}</script>\n<script>${rd(join(here, 'src/whatsnew.js'), 'utf8')}</script>\n` + game.slice(i);
// this version is a hiking game with a name of its own (owner, 2026-12-29). GAME stays: it is the mark inside saved character files, so characters can move between the two games
const NAME = 'Miles From Home';
game = swap(game, '<h1>Born To Live</h1>', `<h1>${NAME}<small>Walk America’s great trails</small></h1>`);
game = swap(game, /<meta name="claude:search" content="[^"]*">/, `<meta name="description" content="${NAME}: walk America’s great long trails as a character you made yourself. Go home, earn your gear, come back.">`);
// a new player starts from Wingit (owner, 2026-12-31), not from the young woman of Born To Live. The name is still theirs to give; until then one from the dice. Whoever has a character already never gets here
game = swap(game, 'if(!o) Object.assign(S,PRESETS[0].s); else', "if(!o){ const w=migrate(PRESETS.find(p=>p.n==='Wingit').s); for(const k in w) S[k]=w[k]; for(const k in META) if(META[k].side&&k in w&&!(k+'#r' in w)) S[k+'#r']=w[k]; } else");
game = swap(game, "if(!S.name) S.name='Mara Quill';", "if(!S.name) S.name='Bram Ashdown';");
// and while they still look like him, he is not among the friends at home: nobody meets a twin
game = swap(game, "p=h&&PRESETS.find(p=>p.who===n); return p?{n,", "p=h&&PRESETS.find(p=>p.who===n); if(p&&n==='Wingit'&&['hair','beard','hat','top','bottom'].every(k=>S[k]===p.s[k])) return null; return p?{n,");
// the number players see is this build's own, new with every update (owner, 2026-12-30: it stood at Born To Live's 7.5.0). The constant VERSION stays Born To Live's: character files and playing together compare it
{ const own = LIVE ? VER : 'preview ' + VER; game = swap(game, "'Born To Live, version '+VERSION); v.onclick", `'Born To Live, version ${own.replace(/^v/, '')}'); v.onclick`); game = swap(game, "say('Born To Live, version '+VERSION)", `say('Born To Live, version ${own.replace(/^v/, '')}')`);
  game = swap(game, /<div id="ver" aria-label="Version [\d.]+">v[\d.]+<\/div>/, `<div id="ver" aria-label="Version ${own}">${own}</div>`); game = swap(game, /<small class="ver">v[\d.]+<\/small>/, `<small class="ver">${own}</small>`); }
game = game.replace(/Born To Live/g, (m, i) => (game.slice(i - 6, i) === "GAME:'" ? m : NAME)).replaceAll('BORN TO LIVE', NAME.toUpperCase());
if (LIVE) { wr(join(out, 'sw.js'), rd(join(here, 'src/sw.js'), 'utf8').replaceAll('%VERSION%', VER).replaceAll('%STAMP%', stamp).replaceAll('%KEEP%', JSON.stringify(Object.values(TRAILS).map(([r]) => JSON.parse(rd(join(root0, '..', r, 'offline.json'), 'utf8')).v)))); wr(join(out, 'version.txt'), VER + ' ' + stamp); }
wr(join(out, 'index.html'), game); console.log(DIR, LIVE ? VER : '', stamp, (game.length / 1e6).toFixed(1) + ' MB game', existsSync(join(out, 'at.html')));
