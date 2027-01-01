// MOVIE MODE (owner, 2027-01-01): ☰ > Hike > 🍿 Movie mode. The hike plays by itself to the end of the trail: nothing on the screen, no stops, no questions, one even speed. It starts in the camera and at
// the speed that are chosen, and only slows down for what is ticked under "Slow down for". For everybody. Also here: the 🐞 button on the hiking screen.
// The hike itself is put aside untouched, like in the cinema (reel.mjs): the movie runs on a copy that counts as a visit. Edits at build time, merged into build.mjs.
export const movie = (swap, ID) => ({
  'main.js': (t) => {
    t = swap(t, 'let reel = null,', 'let movie = null, reel = null,');
    t = swap(t, "function toast(title, sub = '', secs = 5) { ", "function toast(title, sub = '', secs = 5) { if (movie) return; ");
    t = swap(t, 'if (TEST || TRAILER || frozen || reel) return;', 'if (TEST || TRAILER || frozen || reel || movie) return;'); t = swap(t, 'if (TEST || TRAILER || reel || !started ||', 'if (TEST || TRAILER || reel || movie || !started ||');      // closing the game in the middle of a movie: the saved hike is the real one
    t = swap(t, 'ev = trailerOn ||', 'ev = movie || trailerOn ||');
    t = swap(t, /if \(!trailerOn && (!clean && )?!beastNow\(\) && active && !S\.done/, (m) => m.replace('!trailerOn', '!movie && !trailerOn'));
    t = swap(t, 'if (!trailerOn && !beastNow() && sect.atEnd(d)) return;', 'if (!movie && !trailerOn && !beastNow() && sect.atEnd(d)) return;');
    t = swap(t, 'if (!trailerOn && (d > 0 ? S.s >= D.TOTAL_M : S.s <= 0)) {', 'if (!movie && !trailerOn && (d > 0 ? S.s >= D.TOTAL_M : S.s <= 0)) {');
    t = swap(t, 'const carNear = (dt) => { ', 'const carNear = (dt) => { if (movie) return false; ');
    t = swap(t, '  const full = base * paceNow() * runK,', '  const full = movie ? 1.4 * (cfg.hs || 1) * paceNow() * (running ? 2.5 : 1) : base * paceNow() * runK,');      // the same speed uphill and down
    t = swap(t, '!slow || cfg.pace <= 1 ||', '!slow || (cfg.pace <= 1 && !movie?.run) ||');
    t = swap(t, "const footFree = () => started && mode === 'hike' &&", "const footFree = () => started && !movie && mode === 'hike' &&");
    t = swap(t, '  const td = tapDown; tapDown = null;\n', '  const td = tapDown; tapDown = null;\n  if (movie) { if (td && td.n < 2 && performance.now() - td.t < 450) movieBar(!movie.bar); return; }\n');
    t = swap(t, '    keepHiker, shareName:', '    movie: () => !!movie, keepHiker, shareName:');
    t = swap(t, '  reel?.run.tick(dt);\n', '  reel?.run.tick(dt); movieTick(dt);\n');
    t = swap(t, "const was = walking; closeAll(); setWalking(false); reportClosed", "if (e.target.closest('#bugBtn')) report.snap(); const was = walking; closeAll(); setWalking(false); reportClosed");
    return swap(t, 'function warm() {\n', `/* ---------- movie mode ---------- */
const MOVIE_AT = 'trails-movie-${ID}';
function movieAsk() {
  closeAll(); if (movie || !started) return; if (mode !== 'hike' || camp || S.visit || S.fest || flight.air || townWalk || townScene || bath || fall || rescue || beastNow()) return toast('Not right now', 'finish what you are doing first', 4);
  const d = dir(), at = mile(), head = d > 0 ? 0.01 : D.META.total - 0.01; let old = null; try { old = JSON.parse(localStorage.getItem(MOVIE_AT)); } catch { /* none */ } if (!(old?.m > 0 && old.m < D.META.total) || Math.abs(old.m - at) < 0.2) old = null;
  const go = (m, dd) => () => { trail.done(); movieStart(m, dd); };
  trail.ask('🍿 Movie mode', '<p>Sit back: the hike plays to the end of the trail by itself. Nothing on the screen, no stops. It slows down only for what you ticked in ☰ under <b>Slow down for</b>.</p><p>' + (matchMedia('(pointer:fine)').matches ? 'Move the mouse or tap' : 'Tap the screen') + ' for speed, camera and stop. Your own hike waits for you.</p>', [['▶ Play from here', go(at, d)], ...(old ? [['⏯ Go on at mile ' + old.m.toFixed(1), go(old.m, old.d)]] : []), ...(Math.abs(at - head) > 1 ? [['⏮ From the start of the trail', go(head, d)]] : []), ['Not now', () => { trail.done(); setWalking(false); }]]);
}
function movieStart(m, d) {
  if (movie) return; save(); const run = running, back = JSON.stringify(S); movie = { S, d, run, bar: false, hide: 0, save: 0, lock: null };
  S = JSON.parse(back); S.visit = { back }; Object.assign(S, { mode: 'peaceful', route: d > 0 ? 'nobo' : 'sobo', leg: 1, back: false, done: {}, past: {}, vwx: null, dogOut: movie.S.dogOut }); delete S.offS; delete S.owe;
  document.body.classList.add('movie'); audio.start(); settle(); jump(clamp(m * D.MI, 0, D.TOTAL_M)); setWalking(true); movieBar(true);
  const wake = () => navigator.wakeLock?.request('screen').then((l) => { if (movie) movie.lock = l; else l.release(); }, () => {}); wake(); movie.see = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', movie.see);
}
// nothing may stop it: whatever opened is closed again, and the hiker walks on
function movieTick(dt) {
  if (!movie) return; if (mode !== 'hike') { for (const id of ['event', 'arrive', 'camp']) $(id)?.classList.add('hidden'); $('bottom').style.visibility = ''; mode = 'hike'; } if (roam) { const s = S.s; jump(s); }
  running = movie.run && !sightK; if (!walking) setWalking(true);
  if (movie.bar && (movie.hide -= dt) <= 0) movieBar(false);
  if ((movie.save += dt) > 8) { movie.save = 0; movieNote(); }
  if (movie.d > 0 ? S.s >= D.TOTAL_M - 1 : S.s <= 1) movieStop(true);
}
function movieNote(end) { try { if (end) localStorage.removeItem(MOVIE_AT); else localStorage.setItem(MOVIE_AT, JSON.stringify({ m: +mile().toFixed(2), d: movie.d })); } catch { /* private window */ } }
function movieStop(end) {
  if (!movie) return; movieNote(end); const r = movie, at = S.s; document.removeEventListener('visibilitychange', r.see); r.lock?.release?.(); movieBar(false); S = r.S; movie = null; document.body.classList.remove('movie', 'movieBar'); running = false; settle(); jump(S.s); setRunning(r.run); save(); hud();
  const a = (at / D.MI).toFixed(1), b = (S.s / D.MI).toFixed(1), says = end ? 'The end of the trail' : 'The movie stopped at mile ' + a;
  if (S.mode !== 'peaceful' || Math.abs(at - S.s) < 80) return toast('🍿 ' + says, 'your own hike is where you left it, at mile ' + b, 5);
  trail.ask('🍿 ' + says, '<p>Your own hike waits at mile <b>' + b + '</b>. Where do you want to be?</p>', [['🥾 Stay here, mile ' + a, () => { moveHike(S, at / D.MI); settle(); jump(at); save(); hud(); trail.done(); setWalking(false); }], ['↩ Back to mile ' + b, () => { trail.done(); setWalking(false); }]]);
}
const movieBox = document.createElement('div'); movieBox.id = 'movieBar'; movieBox.innerHTML = '<button data-mv="view" aria-label="Camera"></button><button data-mv="run" aria-label="Run"></button><button data-mv="pace" aria-label="Speed"></button><button data-mv="stop">■ Stop</button>'; document.body.append(movieBox);
function movieBar(on) { if (!movie) return; movie.bar = on; movie.hide = 4; document.body.classList.toggle('movieBar', on); if (on) { const q = (k) => movieBox.querySelector('[data-mv=' + k + ']'); q('view').textContent = cfg.view === 'third' ? '🎥' : '👁️'; q('run').textContent = '🏃'; q('run').setAttribute('aria-pressed', !!movie.run); q('pace').textContent = cfg.pace + '×'; } }
function movieDo(k) { if (k === 'stop') return movieStop(); if (k === 'view') setView(cfg.view === 'third' ? 'first' : 'third'); else if (k === 'run') movie.run = !movie.run; else if (k === 'pace') $('pace').onclick(); movieBar(true); }
movieBox.addEventListener('click', (e) => { const k = e.target.closest('[data-mv]')?.dataset.mv; if (movie && k) movieDo(k); });
addEventListener('pointermove', (e) => { if (movie && e.pointerType === 'mouse' && (e.movementX || e.movementY)) { if (!movie.bar) movieBar(true); else movie.hide = Math.max(movie.hide, 3); } }, true);
for (const ev of ['keydown', 'keyup']) addEventListener(ev, (e) => { if (!movie) return; e.stopImmediatePropagation(); if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); if (ev !== 'keydown' || e.repeat) return; const k = { Escape: 'stop', KeyV: 'view', KeyR: 'run' }[e.code]; if (k) movieDo(k); else if (!/^(Shift|Control|Alt|Meta)/.test(e.code)) movieBar(true); }, true);
{ const b = $('movieBtn'); if (b) b.onclick = movieAsk; }
if (TEST || window.__btl) window.__movie = { get on() { return movie; }, start: movieStart, stop: movieStop, ask: movieAsk, speed: () => curSpeed, points: () => [...trail.points.map((e) => [e.kind, e.m]), ...SHELTERS.map((h) => ['shelter', h.m])], go: (m) => jump(m * D.MI) };
function warm() {
`);
  },
  'trailui.js': (t) => swap(t, "    resume = true; G.setWalking(false); G.setMode('event');", "    if (G.movie?.()) return; resume = true; G.setWalking(false); G.setMode('event');"),
  // the developer's button is there for the owner in every browser that has his key, in every kind of hike (owner's Steam Deck, 2027-01-01)
  'dev.js': (t) => { t = swap(t, 'show(get(ON) === HASH);', 'show(get(ON) === HASH || isOwner());'); return swap(t, 'import ', "import { isOwner } from './net.js';\nimport "); },
  'tutorial.js': (t) => { t = swap(t, "{ t: '🐞 Something wrong?', at: ['#menuBtn'],", "{ t: '🐞 Something wrong?', at: ['#bugBtn'],"); return swap(t, 'Open ☰, then <b>❓ Help</b>, and tap <b>🐞 Report a problem</b>. A picture', 'Tap <b>🐞</b>. A picture'); }
});
const bare = ':not(#view):not(#fade):not(#whiteout):not(#movieBar)';
export const movieCss = `body.movie>*${bare}{visibility:hidden!important;opacity:0!important;pointer-events:none!important}body.movie>*${bare} *{visibility:hidden!important;pointer-events:none!important}body.movie:not(.movieBar) #view{cursor:none}
#movieBar{display:none;position:fixed;z-index:40;left:50%;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 8px);transform:translateX(-50%);gap:8px;padding:8px;border-radius:18px;background:rgba(12,20,15,.62)}body.movie.movieBar #movieBar{display:flex}#movieBar button{min-width:52px;height:48px;padding:0 12px;border-radius:12px;border:1px solid rgba(240,232,200,.3);background:rgba(10,16,12,.55);color:#f6ecc4;font:600 17px system-ui,sans-serif;white-space:nowrap}#movieBar [aria-pressed=true]{background:#f1d98c;color:#1d2417}
#bugBtn{position:fixed;right:max(8px,env(safe-area-inset-right));top:calc(env(safe-area-inset-top) + 176px);z-index:3;width:44px;height:38px;padding:0;font-size:19px;line-height:1;border-radius:12px;border:1px solid rgba(240,232,200,.3);background:rgba(10,16,12,.5);opacity:.8;pointer-events:auto;touch-action:manipulation}body:has(:is(#devBtn,#lastBeast):not(.hidden)) #bugBtn{top:calc(env(safe-area-inset-top) + 222px)}@media (orientation:landscape) and (max-height:520px){#bugBtn,body:has(:is(#devBtn,#lastBeast):not(.hidden)) #bugBtn{top:calc(env(safe-area-inset-top) + 122px)}}body:has(#title:not(.hidden)) #bugBtn,body:has(#loading:not(.out)) #bugBtn,body:has(#creator) #bugBtn,body.cine #bugBtn,body.catview #bugBtn{opacity:0;pointer-events:none}`;
export const moviePage = (swap, p) => { p = swap(p, '      <button id="anyBtn">', '      <button id="movieBtn"><i>🍿</i>Movie mode</button>\n      <button id="anyBtn">'); return swap(p, '</body>', '<button id="bugBtn" type="button" data-report title="Report a problem" aria-label="Report a problem">🐞</button>\n</body>'); };
