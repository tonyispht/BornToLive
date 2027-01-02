// partners.js: does a hiking partner face the way he walks (AT-57, AT-60)? Paste in the console of a trail page with ?test after the start, then: await tr(659.6, 24, { amp: 1.9 })
// amp = how widely the stick wanders (radians), auto = the automatic walk, pace, stop = pauses every so many seconds, back = seconds of walking back. Wanted: side and back near 0 (back only with `back`), min above 2
window.nap ??= (n) => new Promise((r) => setTimeout(r, n));
window.tr = async (from, sec, { amp = 0, per = .35, run = true, auto = false, pace = 1, dt = .03, ids = ['juniper'], stop = 0, back = 0, route = 'nobo' } = {}) => {
  const G = __game, S = G.env, F = __btl.foot, ev = document.querySelector('#event'), d = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 57.3, sg = route === 'sobo' ? -1 : 1, was = new Map(), R = { n: 0, gone: 0, side: 0, back: 0, moved: 0, min: 99, max: 0 };
  await G.at(from, { hour: 11, weather: 'clear' }); S.mode = 'challenge'; S.route = route; S.back = false; S.tram = ids.map((id) => ({ id, mi: 3, next: 9000 })); for (let i = 0; i < 20; i++) G.stepOnly(.05); G.cfg.pace = pace;
  for (let i = 0; i < sec / dt; i++) {
    const T = i * dt, P = F.P, on = !stop || T % stop < stop * .65; S.energy = 90; S.water = 3; S.food = 8; S.pee = S.poo = 5; if (!ev.classList.contains('hidden')) [...ev.querySelectorAll('button')].pop()?.click();
    if (auto) { G.walk(on); if (on) G.setRun(run); } else if (on) { const q = F.ahead(back && T > sec * .35 && T < sec * .35 + back ? -6 : 6), a = Math.sin(T * per * 6.28) * amp; F.face(Math.atan2(P.x - q.x, P.z - q.z)); F.push(Math.sin(a), -Math.cos(a), run); } else F.push(0, 0);
    G.stepOnly(dt); R.n++; const L = G.trail.moments.folk(); if (!L.length) R.gone++;
    for (const g of L) { const p = g.position, w = was.get(g); if (w) { const v = Math.hypot(p.x - w[0], p.z - w[1]) / dt, n = G.probe.nearest(p.x, p.z, 60); if (n && v > .25 && v < 30) { const A = G.probe.path(n.s - 2), B = G.probe.path(n.s + 2), e = d(Math.atan2((B.x - A.x) * sg, (B.z - A.z) * sg), g.rotation.y); R.moved++; if (e > 120) R.back++; else if (e > 50) R.side++; } const q = Math.hypot(p.x - P.x, p.z - P.z); if (T > 4) { R.min = Math.min(R.min, q); R.max = Math.max(R.max, q); } } was.set(g, [p.x, p.z]); }
    if (i % 70 === 0) await nap(2);
  }
  F.push(0, 0); G.cfg.pace = 1; return R;
};
