// The developer's cinema on every trail (owner, 2026-12-31): 🛠 > 🎥 Cinema. src/born-reel.js chooses places and moves the camera; here it is tied to the game. Edits at build time, merged into build.mjs.
export const reel = (swap) => ({
  'main.js': (t) => {
    const land = t.includes("from './land.js'"), H = land ? 'LAND.midH(D.latOf(z), D.lonOf(x))' : 'D.demFar(D.latOf(z), D.lonOf(x))', TOP = land ? 'LAND.canopy(D.latOf(z), D.lonOf(x)) || 0' : '([D.H.cypress, D.H.swamp, D.H.hammock, D.H.flatwoods, D.H.sandhill].includes(D.habAt(D.latOf(z), D.lonOf(x))) ? 17 : 3)', READY = land ? 'LAND.ready(S.s) && !landWait && !ease.busy' : '!ease.busy';      // Florida has its whole map on board
    t = swap(t, "import { makeTrailer } from './trailer.js';", "import { makeTrailer } from './trailer.js';\nimport { makeReel } from '@btl/born-reel.js';");
    t = swap(t, 'if (TEST || TRAILER || frozen) return;', 'if (TEST || TRAILER || frozen || reel) return;');
    t = swap(t, 'if (TEST || TRAILER || !started ||', 'if (TEST || TRAILER || reel || !started ||');
    t = swap(t, "let trailerCam = null,", "let reel = null, trailerCam = null,");
    t = swap(t, "mode === 'title' || mode === 'finish' || !!TRAILER)", "mode === 'title' || mode === 'finish' || !!TRAILER || !!reel)");
    t = swap(t, '  if (trailerOn && trailerCam) {', '  reel?.run.tick(dt);\n  if (trailerOn && trailerCam) {');
    return swap(t, 'function warm() {\n', `// The developer's cinema. The hike itself is put aside untouched; the pictures are made with a copy that counts as a visit
function reelStart() {
  if (reel || !isOwner() || !started) return; if (mode !== 'hike' || camp || S.visit || S.fest || flight.air || townWalk || bath || fall || rescue) return toast('Not right now', 'finish what you are doing first', 4);
  closeAll(); setWalking(false); audio.start(); const veil = document.createElement('div'); veil.id = 'reelVeil'; document.body.append(veil); document.body.classList.add('reel');
  reel = { S, cfg: { ...cfg }, fov: trailerFov, veil, tap: 0, lock: null }; const back = JSON.stringify(S); S = JSON.parse(back); S.visit = { back }; Object.assign(S, { mode: 'peaceful', dogOut: S.dogOut, vwx: null }); Object.assign(cfg, { cine: 0, view: 'third', hs: 1, pace: 1 }); trailerOn = true;
  const box = (o) => { const p = new THREE.Vector3(); (o.G || o).getWorldPosition(p); p.y = Math.max(p.y, groundH(p.x, p.z)); return p; };
  const X = { total: D.META.total, dir, s: () => S.s, path: (s) => D.pathPos(clamp(s, 0, D.TOTAL_M), {}), ground: groundH, trunks: (x, z, r) => world.standing(x, z, r).length, canopy: (x, z) => ${TOP},
    places: () => [...D.META.landmarks.map(([m]) => ({ m, w: 3 })), ...D.META.vistas.map(([m]) => ({ m, w: 2 })), ...SITES.map((q) => ({ m: q.m, w: 3 })), ...SHELTERS.map((h) => ({ m: h.m, w: 1 }))].map((p) => ({ ...p, m: clamp(p.m - 0.012 * dir(), 0.03, D.META.total - 0.03) })),
    jump: (m) => { mode = 'hike'; jump(m * D.MI); }, ready: () => ${READY},
    mood: (md, h, w) => { const [a, b] = md.split('-').map(Number), y = +(S.start || '2027').slice(0, 4), d0 = Math.round((trail.date() - J.dateFor(S.start, 1)) / 864e5); S.start = new Date(Date.UTC(y, a - 1, b - d0, 12)).toISOString().slice(0, 10); const sun = trail.sun(), q = /^([rsn])([+-][\\d.]+)?$/.exec(h); S.hour = ((q[1] === 'r' ? sun.rise : q[1] === 's' ? sun.set : (sun.rise + sun.set) / 2) + (+q[2] || 0) + 24) % 24; cfg.weather = w; fogNow = w === 'fog' ? 0.6 : 0; rainA = w === 'rain' ? 1 : 0; snowA = snowNow(); blizA = 0; snowCover = w === 'snow' ? 0.9 : 0; S.wet = w === 'rain' ? 1 : 0; },
    site: () => { let b = null; for (const o of sites.values()) { if (o.site.span > 300) continue; const p = box(o); if (!b && Math.hypot(p.x - P.x, p.z - P.z) < 60) b = p; } if (!b && active?.G && Math.abs(active.s - S.s) < 60) b = box(active); return b; },
    wide: (p) => makeView(p, 0, (x, z) => ${H}, groundH).dir, cam: (eye, at) => { trailerCam = { eye, at }; }, walk: (on) => setWalking(on), dark: (k) => { veil.style.opacity = k; } };
  reel.run = makeReel(X); trailerFov = innerWidth < innerHeight ? 62 : 50; reel.run.start(); const wake = () => navigator.wakeLock?.request('screen').then((l) => { if (reel) reel.lock = l; else l.release(); }, () => {}); wake(); reel.see = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', reel.see);
}
function reelStop() {
  if (!reel) return; const r = reel; document.removeEventListener('visibilitychange', r.see); r.lock?.release?.(); trailerOn = false; trailerCam = null; trailerFov = r.fov; setWalking(false); S = r.S; for (const k in cfg) delete cfg[k]; Object.assign(cfg, r.cfg); rainA = snowA = blizA = snowCover = fogNow = 0; settle(); jump(S.s); reel = null; r.veil.remove(); document.body.classList.remove('reel'); save(); hud(); toast('Back to your hike', 'nothing in the cinema counted', 3);
}
// two quick taps (or Esc) end it; a single tap does nothing, so a brush of the finger does not spoil a recording
for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'touchend', 'click', 'wheel', 'keydown']) addEventListener(ev, (e) => { if (!reel) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); if (ev === 'keydown' && e.code === 'Escape') return reelStop(); if (ev !== 'pointerdown') return; const n = performance.now(); if (n - reel.tap < 420) reelStop(); else reel.tap = n; }, { capture: true, passive: false });
{ const b = document.createElement('button'); b.id = 'devReel'; b.textContent = '🎥 Cinema: sit back and record (two quick taps end it)'; b.onclick = () => reelStart(); ($('devClean') || $('devSpawn')).after(b); }
if (TEST || window.__btl) window.__reelNow = () => reel?.run.now;
if (TEST) window.__reel = { start: reelStart, stop: reelStop, get r() { return reel; } };
function warm() {
`);
  }
});
export const reelCss = 'body.reel>*:not(#view):not(#reelVeil){visibility:hidden!important;opacity:0!important}body.reel>*:not(#view):not(#reelVeil) *{visibility:hidden!important}#reelVeil{position:fixed;inset:0;background:#000;z-index:99999;pointer-events:none}';
