// The developer's cinema (owner, 2026-12-31): the trail shows itself, place after place, for recording the screen. No words, no buttons. Works on all four trails.
// It runs on a copy of the hike marked as a visit (main.js in reel.mjs), so nothing here counts or is saved.
// A place = a mile and a mood (date, hour, weather) with two or three shots. The picture is black while the next place loads, and fades in when the ground, the plants and the shaders are there.
const V = Math, cl = (v, a, b) => V.max(a, V.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (u) => { u = cl(u, 0, 1); return lerp(u, u * u * (3 - 2 * u), 0.75); };
// month-day, hour (r = sunrise, s = sunset, n = middle of the day), weather. The order gives a different look every time
export const MOODS = [
  ['06-18', 'r+0.7', 'clear'], ['10-14', 's-1.6', 'clear'], ['05-08', 'r+1.2', 'fog'], ['07-20', 'n-1', 'clear'], ['09-12', 's-0.35', 'clear'], ['08-05', 'n+1', 'rain'],
  ['10-20', 'r+1.4', 'clear'], ['01-22', 'n+0.5', 'clear'], ['06-02', 's-1.2', 'clear'], ['07-08', 's+1.7', 'clear', 'night'], ['05-24', 'r+2', 'clear'], ['01-10', 'n', 'snow'], ['04-28', 'n+2', 'clear'], ['10-06', 'r+0.5', 'fog']
];
const HOLD = 0.55;                                                  // seconds of dimming at a cut
/** which miles to show: the trail in stretches, never two neighbours in a row, a named place in each when there is one */
export function route(total, places, rnd = V.random) {
  const n = cl(V.round(total / 70), 10, 34), step = [7, 5, 11, 13].find((k) => k * 2 < n && n % k) || 3, out = []; let i = V.floor(rnd() * n);
  for (let k = 0; k < n; k++, i = (i + step) % n) { const a = total * i / n, b = total * (i + 1) / n, L = places.filter((p) => p.m >= a && p.m < b), best = L.filter((p) => p.w > 1), pool = best.length && rnd() < 0.8 ? best : rnd() < 0.5 ? L : []; out.push(pool.length ? pool[V.floor(rnd() * pool.length)] : { m: a + (b - a) * (0.1 + rnd() * 0.8), w: 0 }); }
  return out;
}
// X: total, places(), jump(mile), mood(date, hour, wx), ready(), path(s) -> {x,y,z}, s(), dir(), ground(x,z), canopy(x,z), trunks(x,z,r), site(), wide(at), cam(eye, at, fov), walk(on), hold(on), dark(k), end()
export function makeReel(X) {
  let list = [], at = -1, mood = V.floor(V.random() * MOODS.length), shots = [], shot = -1, t = 0, wait = 0, state = 'load', fails = 0;
  const seg = (s) => X.path(s), floor = (x, z) => X.ground(x, z);
  // a frame along the trail: f metres ahead, r to the right, up above the ground
  const spot = (s0, f, r, up) => { const d = X.dir(), p = seg(s0 + f * d), q = seg(s0 + (f + 4) * d), l = V.hypot(q.x - p.x, q.z - p.z) || 1, x = p.x - (q.z - p.z) / l * r, z = p.z + (q.x - p.x) / l * r; return [x, V.max(p.y - 0.4, floor(x, z)) + up, z]; };
  const smoothY = (s0, f, up) => { let y = 0; for (const o of [-5, -2.5, 0, 2.5, 5]) y += spot(s0, f + o, 0, 0)[1] / 5; return y + up; };
  const tops = (x, z) => { let c = 0; for (const [a, b] of [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]) c = V.max(c, X.canopy(x + a, z + b) || 0); return c; };
  // how free the line between two points is of trunks and ground
  const blocked = (a, b) => { let n = 0; for (let k = 1; k < 12; k++) { const u = k / 12, x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), z = lerp(a[2], b[2], u), g = floor(x, z); if (g > y - 0.15) n += 3; if (k % 2 && y - g < 14) n += X.trunks(x, z, 1.6); } return n; };
  const KINDS = {
    // along the path at a walker's height, unhurried
    glide(s0) { return { dur: 9, step(u) { const f = 3 + u * 15, p = spot(s0, f, 0.1, 0), l = spot(s0, f + 11, 0, 0); X.cam([p[0], smoothY(s0, f, 1.55), p[2]], [l[0], smoothY(s0, f + 11, 1.6), l[2]]); } }; },
    // close to the ground, rising
    low(s0) { return { dur: 8, step(u) { const k = ease(u), f = 4 + u * 5, p = spot(s0, f, 0.35, 0), l = spot(s0, f + 9, -0.5, 0); X.cam([p[0], smoothY(s0, f, lerp(0.42, 1.25, k)), p[2]], [l[0], smoothY(s0, f + 9, lerp(1.5, 2.1, k)), l[2]]); } }; },
    // the hiker comes towards the camera
    meet(s0) { let d = 15; for (const q of [17, 14, 11]) { d = q; const e = spot(s0, q, 0.75, 0.8); if (!blocked(e, spot(s0, 0, 0, 1.2))) break; } const e = spot(s0, d, 0.75, 0.8); return { walk: true, dur: 9, step(u) { const h = seg(X.s()); X.cam([e[0], e[1] + u * 0.25, e[2]], [h.x, h.y + lerp(1.15, 1.35, u), h.z]); } }; },
    // beside and behind him
    follow(s0) { let side = 1, best = 1e9; for (const q of [1, -1]) { const n = blocked(spot(s0, -5, 1.6 * q, 1.9), spot(s0, 0, 0, 1.3)) + blocked(spot(s0, 5, 1.6 * q, 1.9), spot(s0, 10, 0, 1.3)); if (n < best) { best = n; side = q; } } let L = null; return { walk: true, dur: 9, step(u, dt) { const s = X.s(), h = seg(s), k = ease(u), p = spot(s, lerp(-5.2, -3.4, k), side * lerp(0.7, 1.5, k), lerp(2.1, 1.7, k)), a = spot(s, 5, 0, 1.2), e = [...p, lerp(h.x, a[0], 0.5), lerp(h.y + 1.15, a[1], 0.5), lerp(h.z, a[2], 0.5)]; const q = L ? 1 - V.exp(-dt * 2.6) : 1; L = L ? L.map((v, i) => v + (e[i] - v) * q) : e; X.cam(L.slice(0, 3), L.slice(3)); } }; },
    // above the trees, drifting, with the widest view in front
    wide(s0) { const p = seg(s0), dir = X.wide(p), sx = -V.sin(dir), sz = -V.cos(dir), c = tops(p.x, p.z), h = c > 4 ? c + 9 : 9; return { dur: 10, step(u) { const k = ease(u), a = dir + lerp(0.24, -0.24, k), b = lerp(12, -8, k), side = lerp(-7, 7, k), x = p.x - sx * b - sz * side, z = p.z - sz * b + sx * side, y = V.max(p.y, floor(x, z)) + lerp(h, h + 9, k); X.cam([x, y, z], [x - V.sin(a), y - lerp(0.19, 0.1, k), z - V.cos(a)]); } }; },
    // over the treetops along the trail
    fly(s0) { const p = seg(s0), c = tops(p.x, p.z), h = c > 4 ? c + 6 : 10, top = V.max(...[-45, -20, 0, 20, 45, 75].map((f) => spot(s0, f, 0, 0)[1])); return { dur: 9, step(u) { const f = lerp(-42, 38, u), a = spot(s0, f, 0, 0), l = spot(s0, f + 60, 0, 0), m = lerp(smoothY(s0, f, 0), top, 0.6); X.cam([a[0], m + h, a[2]], [lerp(a[0], l[0], 0.9), m + h - 11, lerp(a[2], l[2], 0.9)]); } }; },
    // a slow part of a circle round something built or famous
    round(s0, G) { let best = null; for (const r of [15, 21]) for (let i = 0; i < 16; i++) { const a = i / 16 * V.PI * 2; let n = r > 15 ? 0.5 : 0; for (const o of [-0.3, 0, 0.3]) { const x = G.x + V.sin(a + o) * r, z = G.z + V.cos(a + o) * r, e = [x, V.max(floor(x, z), G.y - 1) + 3.2, z]; n += blocked(e, [G.x, G.y + 1.8, G.z]); } if (!best || n < best.n) best = { n, a, r }; } if (best.n > 7) return null;
      return { dur: 10, step(u) { const a = best.a + lerp(-0.3, 0.3, ease(u)), x = G.x + V.sin(a) * best.r, z = G.z + V.cos(a) * best.r; X.cam([x, V.max(floor(x, z), G.y - 1) + lerp(3.6, 2.8, u), z], [G.x, G.y + 1.9, G.z]); } }; },
    // up through the branches at the stars, or at the moving leaves
    sky(s0) { return { dur: 9, step(u) { const p = spot(s0, 4, 0, 0), a = 0.6 + u * 0.35, e = lerp(0.62, 0.95, ease(u)); X.cam([p[0], p[1] + 1.4, p[2]], [p[0] + V.sin(a) * V.cos(e), p[1] + 1.4 + V.sin(e), p[2] + V.cos(a) * V.cos(e)]); } }; }
  };
  const FIRST = ['glide', 'meet', 'low', 'follow'];
  function go() {
    if (++at >= list.length) { list = route(X.total, X.places()); at = 0; } const M = MOODS[mood = (mood + 1) % MOODS.length]; shots = []; shot = -1; t = wait = 0; state = 'load'; X.dark(1); X.walk(false); X.jump(list[at].m); X.mood(...M);
  }
  function plan() {
    const s0 = X.s(), M = MOODS[mood], G = X.site(), names = [FIRST[at % 4]], out = []; if (M[3] === 'night') names.splice(0, 1, 'sky'); if (G) names.unshift('round'); const murk = M[2] !== 'clear'; if (murk) { for (const n of ['glide', 'follow']) if (!names.includes(n)) names.push(n); } else { names.push(at % 2 ? 'fly' : 'wide'); if (at % 3 === 2 && !G) names.push(names.includes('wide') ? 'low' : 'wide'); }      // from above, rain and fog are only white
    for (const n of names) { const q = KINDS[n](s0, G); if (q) out.push(Object.assign(q, { name: n })); } return out;
  }
  const cut = (i) => { shot = i; t = 0; X.walk(!!shots[i].walk); shots[i].step(0, 0); };
  return {
    start() { list = route(X.total, X.places()); at = -1; go(); wait = -2.2; }, get now() { return { place: list[at], mood: MOODS[mood], state, shot: shots[shot]?.name, t }; }, skip: go,
    // called once a picture, after the game has set its own camera
    tick(dt) {
      if (state === 'load') { wait += dt; X.dark(1); if (wait < 0.7) return; const ok = X.ready(); if (!ok && wait < 14) return; if (!shots.length) { shots = plan(); cut(0); } fails += 1; shots[0].step(0, 0); if (fails < 14 || wait < 1.6) return; fails = 0; state = 'show'; cut(0); return; }      // some pictures are drawn in the dark first: what the camera sees is then ready
      const q = shots[shot]; t += dt; const u = t / q.dur, first = shot === 0, last = shot === shots.length - 1; q.step(V.min(1, u), dt);
      X.dark(1 - cl(V.min(t / (first ? 1.1 : HOLD), (q.dur - t) / (last ? 1 : HOLD)), 0, 1)); if (u >= 1) { if (last) go(); else cut(shot + 1); }
    }
  };
}
