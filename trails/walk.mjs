// WALK ANYWHERE (owner, 2026-12-29: "you should be able to walk anywhere you want at anytime, while also having the auto walk that stays on trail").
// One stick at the bottom middle, as in the jungle: the hiker goes the way it points on the screen, on the path or off it. The Walk button is the auto walk:
// from the woods it leads back to the path and then follows it. At a shelter or at your own camp "Walk around" closes the panel; a pill brings it back.
// Trees, walls, tables and fires are solid; the floor of an open shelter can be stepped onto. There is no edge of the world any more.
// The trail's own files are not changed: these are edits at build time, merged into build.mjs like beauty.mjs. R = roam in main.js: { x, z, yaw, free (led by the stick), d (metres from the path) }
const CODE = String.raw`
/* ---------- walk anywhere ---------- */
const foot = { id: null, cand: null, x: 0, y: 0, cx: 0, cy: 0, mine: false, k: 0, told: 0, camp: null, L: [], lx: 1e9, lz: 1e9, floor: null, edge: -99, step: 0, sp: false, m: 0, r: 0, s: 0, v: 0, ran: 0, gait: 0, byKeys: false, look: -99, shift: 0, swing: false }, FOOT_R = 42;
const keysWalk = () => window.__btl.turn.keys;      // the setting "Keys and direction pad": they walk, or they turn the view (owner, 2027-01-01)
const turns = () => window.__btl.turn.on;      // the setting "Camera turns with you" (ui.js)
const noStick = () => window.__btl.ui?.stick === false;      // switched off in the menu (ui.js): the arrows lead instead, and holding one walks
const footFree = () => started && mode === 'hike' && !flight.air && !clean && !document.body.classList.contains('uiedit') && !watchNow() && !fall && !rescue && !bath && !townWalk && !townScene && !collapsing;
const strolling = () => !!foot.camp && foot.camp === active && !!roam && !roam.auto && Math.hypot(roam.x - campAt().x, roam.z - campAt().z) < 160;
const campAt = () => (active.wild ? active.site : active.G.position);
const nearPath = () => !roam || (roam.free && (roam.d ?? 99) < 12);
{ const el = $('stick'), knob = el.firstChild;
  const zone = (e) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); if (s.display === 'none') return false; const cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (e.pointerType === 'mouse') return e.button === 0 && Math.hypot(e.clientX - cx, e.clientY - cy) < r.width / 2; return Math.hypot(e.clientX - cx, e.clientY - cy) < Math.max(56, r.width * 0.85); };      // only around the stick itself, wherever it has been moved to (owner, 2027-01-02: it came up too high on the screen; it used to be a wide band across the bottom)
  const draw = () => { el.style.left = foot.cx + 'px'; el.style.top = foot.cy + 'px'; };
  const off = () => { foot.id = foot.cand = null; foot.x = foot.y = 0; foot.sp = false; el.className = 'rest'; el.removeAttribute('style'); knob.style.transform = ''; };
  foot.off = () => { if (foot.id !== null || foot.cand) off(); };
  // the same stick as at home (UI.stick in Born To Live), number for number: a light push walks, the edge runs, well past the edge sprints
  const move = (e) => { let dx = e.clientX - foot.cx, dy = e.clientY - foot.cy; { const l = Math.hypot(dx, dy), m = FOOT_R * 2.35; if (l > m) { const k = 1 - m / l; foot.cx += dx * k; foot.cy += dy * k; dx -= dx * k; dy -= dy * k; draw(); } }
    const d = Math.hypot(dx, dy), q = Math.min(d, FOOT_R), mag = clamp((q - 4) / (FOOT_R - 4), 0, 1); foot.x = d ? dx / d * mag : 0; foot.y = d ? -dy / d * mag : 0; foot.sp = foot.sp ? d > FOOT_R * 1.55 : d > FOOT_R * 2.05; el.classList.toggle('run', mag > 0.8); el.classList.toggle('spr', foot.sp); knob.style.transform = 'translate(' + (d ? dx / d * q : 0) + 'px,' + (d ? dy / d * q : 0) + 'px)'; lastInput = t; };
  addEventListener('pointerdown', (e) => { if (foot.id !== null || foot.cand || !footFree() || e.target.closest?.('button,a,input,select,textarea,label,.modal,.panel') || !zone(e)) return; audio.start(); foot.cand = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, true);
  // a tap there is still a tap on whatever stands behind it; the stick comes up once the thumb moves
  addEventListener('pointermove', (e) => { if (foot.cand?.id === e.pointerId) { if (Math.hypot(e.clientX - foot.cand.x, e.clientY - foot.cand.y) < 7) { e.stopPropagation(); return; } foot.id = e.pointerId; foot.cx = foot.cand.x; foot.cy = foot.cand.y; foot.cand = null; touches.delete(e.pointerId); drag = null; tapDown = null; el.className = ''; draw(); } if (e.pointerId !== foot.id) return; e.preventDefault(); e.stopPropagation(); move(e); }, { capture: true, passive: false });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (e.pointerId === foot.id || e.pointerId === foot.cand?.id) off(); }, true);
  addEventListener('keydown', (e) => { if (/^Shift/.test(e.code) && !e.repeat) { const n = performance.now(); foot.dash = n - foot.shift < 380; foot.shift = n; } }); addEventListener('keyup', (e) => { if (/^Shift/.test(e.code)) foot.dash = false; });
  addEventListener('blur', () => { foot.dash = false; foot.off(); for (const k in keys) keys[k] = false; }); }
window.__btl.foot = { get P() { return P; }, get active() { return active; }, face(y) { heading = y; yawOff = 0; }, far: () => farOut, push(x, y, sp) { if (foot.id !== null || !footFree()) return false; foot.x = x; foot.y = -y; foot.sp = sp; return true; }, look(x, y) { yawOff -= x; pitchOff = clamp(pitchOff - y, -0.9, atCamp() ? 0.32 : 0.9); lastInput = foot.look = t; }, ahead: (m) => D.pathPos(clamp(S.s + m * dir(), 0, D.TOTAL_M), {}), clock: () => fktHours(), trees: (r) => world.standing(P.x, P.z, r), get fall() { return fall; }, gait: () => [foot.gait, +foot.v.toFixed(2), +curSpeed.toFixed(2)] };      // for the tests
// the 🏃 button and R while you walk with keys, a direction pad or a controller: walk, run, sprint (owner's Steam Deck, 2027-01-01: the button did nothing there). By auto walk and with the thumb stick it is the old run switch
const gaitShow = () => { const b = $('runBtn'), g = foot.gait; b.textContent = g === 2 ? '💨' : '🏃'; b.classList.toggle('on', g > 0 || running); b.title = ['Run (R)', 'Sprint (R)', 'Walk (R)'][g]; };
function gaitNext() {
  if (!(foot.byKeys && (foot.mine || !walking))) return false; const g = (foot.gait + 1) % 3; if (g && breath.out) { toast('Catch your breath first', 'then you can run again', 3); return true; } if (g && S.mode !== 'peaceful' && S.energy <= 12) { toast('Too tired to run', 'rest or eat first', 3); return true; }
  foot.gait = g; foot.keepRun = running = g > 0; gaitShow(); toast(['🚶 Walk', '🏃 Run', '💨 Sprint'][g], '', 1.5); return true;
}
function footTick(dt) {
  const ok = footFree(); document.body.classList.toggle('foot', ok || (mode === 'hike' && !flight.air && document.body.classList.contains('uiedit'))); if (!ok) foot.off();
  const kx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), ky = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), kl = keysWalk() ? Math.hypot(kx, ky) : 0, km = kl ? (keys.ShiftLeft || keys.ShiftRight || foot.gait ? 1 : 0.55) / kl : 0, onKeys = !foot.x && !foot.y && kl > 0;
  const x = onKeys ? kx * km : foot.x, y = onKeys ? ky * km : foot.y, mag = Math.min(1, Math.hypot(x, y)); if (drag) foot.look = t;
  if (ok && mag > 0.04) {
    foot.byKeys = onKeys || foot.id === null;
    if (!roam) { startRoam(heading + yawOff); if (!roam) return; roam.d = 0; }
    if (!roam.free) { roam.free = true; roam.auto = false; roam.drunk = 0; }
    heading += yawOff; yawOff = 0; lastInput = t; cineK = 0;                                   // the picture stays where you turned it; the hiker turns
    const a = Math.atan2(-x, y), want = heading + a; roam.yaw += Math.atan2(Math.sin(want - roam.yaw), Math.cos(want - roam.yaw)) * Math.min(1, dt * 11);
    { // pace: walk, run, sprint, easing from one to the next as at home. Not in deep water, and not when worn out
      const worn = S.mode !== 'peaceful' && S.energy < 12, to = (k, v, up, down) => { foot[k] += (v - foot[k]) * (1 - Math.exp(-dt * (v > foot[k] ? up : down))); };
      if (!foot.mine) { foot.keepRun = running; foot.gait = running ? Math.max(1, foot.gait) : 0; gaitShow(); foot.m = 0.3; foot.r = foot.s = 0; }
      to('m', Math.min(1, mag / 0.55), 5, 6); to('r', worn ? 0 : smooth(0.6, 0.95, mag), 4.6, 4.6); const go = foot.r > 0.55 && mag > 0.9 && (foot.gait === 2 && foot.byKeys || (onKeys ? !!foot.dash : foot.sp)) && wade.depth < 0.8 && !worn; to('s', go ? 1 : 0, 2.6, 3.6);
      foot.v = foot.m * lerp(lerp(1.4, 3.2, foot.r), 5.4, foot.s); if (breath.out) foot.v = Math.min(foot.v, 1.5); running = foot.r > 0.5 && !breath.out; sprintK = foot.s; if (go && S.mode !== 'peaceful') S.energy = Math.max(0, S.energy - dt * 0.05);
      if (running && !go && (foot.ran += dt) > 5) { foot.ran = -1e9; try { if (!localStorage['btl.sprint']) { localStorage['btl.sprint'] = 1; toast('You can sprint too', matchMedia('(pointer:fine)').matches ? 'tap Shift twice and hold it' : 'pull the stick well past its edge', 5); } } catch { /* private window */ } } }
    foot.swing = false; if (turns() && t - foot.look > 1.6) { const e = Math.atan2(Math.sin(roam.yaw - heading), Math.cos(roam.yaw - heading)); heading += Math.sin(e) * Math.min(1, Math.abs(e) * 2) * dt * window.__btl.turn.RATE * foot.m; }      // and the view turns with them, as at home
    foot.mine = true; if (!walking) { setWalking(true); $('walk').textContent = '▶ Walk'; $('walk').classList.remove('stop'); }
  } else if (foot.mine) { foot.mine = false; foot.swing = turns() && !!roam && t - foot.look > 1.6; running = !!foot.keepRun; foot.m = foot.r = foot.s = 0; if (walking) setWalking(false); curSpeed = 0; }
  if (foot.swing && (!roam?.free || drag || !turns() || Math.abs(Math.sin((roam.yaw - heading) / 2)) < 0.012)) foot.swing = false;      // let go of the stick: the view comes round behind, once
  if (S.offS !== undefined && !roam && ok) { const q = S.offS; delete S.offS; if (!S.visit && Math.abs(q - S.s) > 3) jump(q); }          // the game was closed in the woods: back to where the trail was left
  campPill(ok); document.body.classList.toggle('onpath', !!roam && !!roam.free && (roam.d ?? 0) < 2.5);
}
/* FAIR MILES (owner, 2026-12-29). On the trail the stick is the same hike as the auto walk: every step forward goes through advance(), with its miles, clock, water, feet, energy,
   shelters, towns and finish. However fast it looks, the hiking clock never runs quicker than this hiker could walk or jog that ground; slower than that it takes its full time.
   Steps back are not trail miles, and the same ground is not counted twice. Off the trail nothing counts as trail; coming back further ahead, the clock is charged for the part that was
   skipped, and it is not added to the miles walked (a few steps round a puddle are). Saved in S: offS where the trail was left, offT seconds and offD metres since, owe metres walked back */
const FOOT_ON = 4;
function footTrail(dt, nx, nz, n, step) {
  if (S.visit || S.fest || beastNow()) { delete S.offS; return false; } const d = dir();
  if (n.d >= FOOT_ON) { if (S.offS === undefined) { S.offS = S.s; S.offT = S.offD = 0; } S.offT += dt; S.offD += step; return false; }
  if (S.offS !== undefined) footBack(n.s);
  if (!foot.mine) return false;
  const ds = (n.s - S.s) * d;
  if (Math.abs(ds) > Math.max(6, step * 4)) { S.offS = S.s; S.offT = S.offD = 0; footBack(n.s); return false; }          // the path doubles back here and the other leg is nearer now: a shortcut too
  if (ds <= 0) { S.owe = (S.owe || 0) - ds; S.retraced = (S.retraced || 0) - 2 * ds / D.MI; return false; }
  let go = ds; if (S.owe > 0) { const q = Math.min(S.owe, go); S.owe -= q; go -= q; if (go < 1e-4) return false; S.s = clamp(S.s + d * q, 0, D.TOTAL_M); }
  roam.x = nx; roam.z = nz; const v = curSpeed; foot.step = go; try { advance(dt); } finally { foot.step = 0; } if (mode === 'hike') curSpeed = v; return true;
}
function footBack(s) {
  const d = dir(), skip = (s - S.offS) * d; S.s = clamp(s, 0, D.TOTAL_M);
  if (skip > 1) { const late = skip / (1.4 * (S.type === 'fkt' ? 1.9 : 1) * (cfg.hs || 1)) - (S.offT || 0); if (late > 0) { S.hikerSec += late; addHours(late / 3600); }
    if (skip < 120 && skip < (S.offD || 0) * 1.3) S.hiked += skip; else if (skip > 40) toast('That was a shortcut', Math.round(skip * 3.28) + ' ft of trail skipped: it is not in your miles', 5); }
  else if (skip < -1) { S.owe = (S.owe || 0) - skip; S.retraced = (S.retraced || 0) - 2 * skip / D.MI; }
  delete S.offS; delete S.offT; delete S.offD;
}
/* what cannot be walked through, and the floor of a lean-to */
const OPEN_SHELTERS = { lean: 0.87, smokies: 0.90, shenandoah: 0.87, newengland: 0.62, quarry: 0, ski: 0.86 };
// open campsites, and roofs on posts (Florida and the western trails): nothing to bump into but the fire, the tables, the toilet and your own tent
const BARE = new Set(['camp', 'own', 'box', 'back', 'cg', 'ranch', 'prim', 'rec', 'pavilion']), western = () => !!active.mine && !active.wild;
const fireAt = () => (active.fire?.parent === active.G ? [active.fire.position.x, active.fire.position.z] : [0.3, active.dims.Dp / 2 + 2.6]);
const tablesAt = () => (western() ? (active.style === 'cg' ? [[-2.5, 1.5], [4.6, -1.6]] : active.style === 'ranch' ? [[-1.7, -0.3]] : []) : [[-active.dims.W2 / 2 - 1.9, 2.4], ...(/^(rec|pavilion)$/.test(active.style) ? [[-1.4, -0.3], [1.5, -0.3]] : [])]);
const privyAt = () => { if (!active.privy) return null; const b = active.privy().box; if (!b) return [active.dims.W2 / 2 + 1.6, -2.6]; const v = active.G.worldToLocal(b.clone()); return [v.x, v.z]; };
function footSolid(x, z) {
  if (Math.hypot(x - foot.lx, z - foot.lz) > 2.5) { foot.lx = x; foot.lz = z; foot.L = world.standing(x, z, 5); }
  for (const q of foot.L) { const r = Math.min(q.r, 0.9) + 0.24, dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { x = q.x + dx / d * r; z = q.z + dz / d * r; } }
  if (active?.wild) { const q = active.site, k = active.kind, r = k === 'tent' || k === 'tarp' ? 1.35 : k === 'hammock' ? 0 : 0.55; const push = (cx, cz, r) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { x = cx + dx / d * r; z = cz + dz / d * r; } }; if (r) push(q.x, q.z, r); if (active.fireOk) push(active.fire.position.x, active.fire.position.z, 0.7); }
  else if (active?.dims && Math.hypot(x - active.G.position.x, z - active.G.position.z) < 18) {
    const G = active.G, c = Math.cos(G.rotation.y), s = Math.sin(G.rotation.y), wx = x - G.position.x, wz = z - G.position.z; let lx = wx * c - wz * s, lz = wx * s + wz * c; const { W2, Dp } = active.dims, open = OPEN_SHELTERS[active.style], R = 0.3;
    const box = (x0, x1, z0, z1) => { if (lx <= x0 - R || lx >= x1 + R || lz <= z0 - R || lz >= z1 + R) return; const a = lx - x0 + R, b = x1 + R - lx, d = lz - z0 + R, e = z1 + R - lz, m = Math.min(a, b, d, e); if (m === a) lx = x0 - R; else if (m === b) lx = x1 + R; else if (m === d) lz = z0 - R; else lz = z1 + R; };
    if (BARE.has(active.style)) { if (western() && active.mine.visible) { const m = active.mine.position, dx = lx - m.x, dz = lz - m.z, d = Math.hypot(dx, dz); if (d < 1.35 && d > 1e-4) { lx = m.x + dx / d * 1.35; lz = m.z + dz / d * 1.35; } } } else if (open === undefined) box(-W2 / 2, W2 / 2, -Dp / 2, Dp / 2); else { box(-W2 / 2 - 0.1, W2 / 2 + 0.1, -Dp / 2 - 0.12, -Dp / 2 + 0.12); for (const q of [-1, 1]) box(q * W2 / 2 - 0.12, q * W2 / 2 + 0.12, -Dp / 2, Dp / 2); if (active.style === 'quarry') for (const q of [-1.7, 1.7]) box(q - 0.1, q + 0.1, -Dp / 2, Dp / 2); }
    for (const [x, z] of tablesAt()) box(x - 0.75, x + 0.75, z - 0.9, z + 0.9); if (!western()) box(-W2 / 2 - 2.1, -W2 / 2 - 1.7, -2.1, -1.3); { const p = privyAt(), q = active.style === 'cg' ? 1.25 : 0.7; if (p) box(p[0] - q, p[0] + q, p[1] - q, p[1] + q); }
    { const [fx, fz] = fireAt(), dx = lx - fx, dz = lz - fz, d = Math.hypot(dx, dz); if (d < 0.75 && d > 1e-4) { lx = fx + dx / d * 0.75; lz = fz + dz / d * 0.75; } }
    x = G.position.x + lx * c + lz * s; z = G.position.z - lx * s + lz * c;
  }
  return [x, z];
}
// a floor you can stand on: only for feet, the drawn ground stays as it is (as bridges do it)
function footFloor() {
  const a = active && !active.wild && OPEN_SHELTERS[active.style] !== undefined ? active : null; if (foot.floor?.of === a || (!a && !foot.floor)) return;
  if (foot.floor) { const i = pads.indexOf(foot.floor.pad); if (i >= 0) pads.splice(i, 1); foot.floor = null; }
  if (!a) return; const G = a.G, c = Math.cos(G.rotation.y), s = Math.sin(G.rotation.y), { W2, Dp } = a.dims, back = OPEN_SHELTERS[a.style], X = G.position.x, Z = G.position.z, Y = G.position.y;
  const pad = { x: X, z: Z, r: 0, under: (x, z, h) => h, shape(x, z, h) { const wx = x - X, wz = z - Z; if (wx * wx + wz * wz > 60) return h; const lx = Math.abs(wx * c - wz * s), lz = wx * s + wz * c; if (lx > W2 / 2 || lz < -Dp / 2 || lz > Dp / 2 + 0.34 || (a.style === 'quarry' && lx < 1.7)) return h; const f = Y + 0.55, b = back ? Y + back : f, k = lz < -Dp / 2 + 2 ? 1 : lz < -Dp / 2 + 2.25 ? 1 - (lz + Dp / 2 - 2) * 4 : 0, top = f + (b - f) * k; return lz > Dp / 2 ? h + (top - h) * (1 - (lz - Dp / 2) / 0.34) : top; } };
  pads.push(pad); foot.floor = { of: a, pad };
}
/* the way back to the camp or shelter panel */
const pill = document.createElement('button'); pill.id = 'campPill'; pill.type = 'button'; pill.innerHTML = '🏕️<small>Camp</small>'; pill.hidden = true; $('stBack').innerHTML = '↩<small>Trail</small>'; $('stBack').title = 'Back to the trail'; { const col = $('stBack').parentElement.querySelector('.stcol'); col.prepend(pill, $('stBack')); }
function campPill(ok) { let on = ok && active && !trail.townHere() && (active.wild || active.s !== undefined); if (on) { const c = campAt(); on = Math.hypot(P.x - c.x, P.z - c.z) < (active.wild ? 20 : 22) && (active.wild || !walking || foot.mine); } if (pill.hidden === !on) { if (on && pill.of !== active) { pill.of = active; pill.innerHTML = '🏕️<small>' + (active.wild || BARE.has(active.style) ? 'Camp' : 'Shelter') + '</small>'; pill.title = active.wild ? 'Your camp' : active.data.n; } return; } pill.hidden = !on; if (on) { pill.of = active; pill.innerHTML = '🏕️<small>' + (active.wild || BARE.has(active.style) ? 'Camp' : 'Shelter') + '</small>'; pill.title = active.wild ? 'Your camp' : active.data.n; } }
pill.onclick = () => { if (mode !== 'hike' || !active) return; setWalking(false); foot.off(); if (foot.mine) running = !!foot.keepRun; foot.mine = false; foot.camp = active; mode = 'arrive'; $('bottom').style.visibility = 'hidden'; if (!active.wild && !S.visited.includes(active.data.m)) { S.visited.push(active.data.m); trail.note('Reached ' + active.data.n + '.'); } arrivePanel(); show('arrive'); };
/* tap what stands there: the shelter, the privy, the fire, the picnic table, your own bed */
const TAPS = {
  bed: () => [active.wild ? 'Your camp' : active.data.n, S.type === 'fkt' ? [] : [['sleep', active.wild ? '😴 Turn in for the night' : '😴 Sleep here tonight']]],
  privy: () => ['🚽 The privy', [['usePrivy', '🚽 Use it']]],
  fire: () => [active.wild ? 'Your fire' : 'The fire ring', [['fire', active.wild && !active.fireOk ? '🌄 Sit outside a while' : '🔥 Sit by the fire']]],
  table: () => ['The picnic table', [['cook', '🍳 Eat, cook or make coffee']]]
};
function footTap() {
  if (beastNow() || watchNow() || townWalk) return false; const R = ray.ray;
  for (const [m, o] of privyObjs) if (Math.hypot(o.position.x - P.x, o.position.z - P.z) < 40 && ray.intersectObject(o, true).length) { setWalking(false); bathroom(); return true; }
  if (!active) return false; const c = campAt(); if (Math.hypot(c.x - P.x, c.z - P.z) > 40) return false;
  const B = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)), L = []; let q = R;
  if (active.wild) { const y = groundH(c.x, c.z), f = active.fire.position; L.push(['bed', B(c.x - 1.3, y, c.z - 1.3, c.x + 1.3, y + 1.6, c.z + 1.3)], ['fire', B(f.x - 0.8, f.y - 0.2, f.z - 0.8, f.x + 0.8, f.y + 1, f.z + 0.8)]); }
  else if (active.dims) { const { W2, Dp } = active.dims, [fx, fz] = fireAt(), pv = privyAt(); active.G.updateMatrixWorld(true); q = R.clone().applyMatrix4(new THREE.Matrix4().copy(active.G.matrixWorld).invert()); if (!BARE.has(active.style)) L.push(['bed', B(-W2 / 2 - 0.3, 0, -Dp / 2 - 0.3, W2 / 2 + 0.3, 3.2, Dp / 2 + 0.3)]); else if (western() && active.mine.visible) { const m = active.mine.position; L.push(['bed', B(m.x - 1.4, m.y - 0.3, m.z - 1.4, m.x + 1.4, m.y + 1.5, m.z + 1.4)]); } L.push(['fire', B(fx - 0.8, -0.2, fz - 0.8, fx + 0.8, 1, fz + 0.8)]); for (const [x, z] of tablesAt()) L.push(['table', B(x - 0.9, 0, z - 1, x + 0.9, 1, z + 1)]); if (pv) L.push(['privy', B(pv[0] - 0.95, 0, pv[1] - 0.95, pv[0] + 0.95, 2.8, pv[1] + 0.95)]); }
  let k = null, bd = 1e9; const v = new THREE.Vector3(); for (const [n, b] of L) if (q.intersectBox(b, v)) { const d = v.distanceTo(q.origin); if (d < bd) { bd = d; k = n; } }
  if (!k) return false;
  setWalking(false); foot.off(); if (foot.mine) running = !!foot.keepRun; foot.mine = false; foot.camp = active; if (!roam) { foot.told = 1; startRoam(heading); if (roam) { roam.d = 0; roam.free = true; } }
  const [h, acts] = TAPS[k](); mode = 'arrive'; $('bottom').style.visibility = 'hidden';
  $('arrive').innerHTML = '<h2>' + h + '</h2><div class="choices">' + acts.map(([a, n]) => '<button data-act="' + a + '">' + n + '</button>').join('') + (k === 'privy' ? '' : '<button data-act="full">🏕️ Everything here</button>') + '<button data-act="stroll">🚶 Keep walking</button></div>'; show('arrive'); return true;
}
function stroll() {
  const again = foot.camp === active && foot.said === active; foot.said = active; foot.camp = active; if (!active.wild) S.done[active.data.m] = 1; show('arrive', false); $('bottom').style.visibility = ''; mode = 'hike'; setWalking(false);
  if (!roam) { foot.told = 1; startRoam(heading); if (roam) { roam.d = 0; } } if (roam) { roam.free = true; roam.auto = false; roam.yaw = heading; }
  if (!again) toast(active.wild ? 'Look around' : 'Make yourself at home', matchMedia('(pointer:fine)').matches ? 'W A S D to walk · click things to use them' : 'tap the shelter, privy, table or fire to use it', 5);
}
`;
export const walk = (swap) => ({
  'main.js': (t) => {
    t = swap(t, '// phones make no click for a second finger while the first is held down', (/\bclean = /.test(t) ? '' : 'const clean = false;          // this game has no clean screen for filming\n') + CODE + '\n// phones make no click for a second finger while the first is held down');
    t = swap(t, "  if (mode === 'hike' && !fall) {\n    const st = flight.air ? 0 : steerIn();\n", "  footTick(dt); footFloor();\n  if (mode === 'hike' && !fall) {\n    const st = flight.air || !(steerL || steerR) ? 0 : steerIn(); if (st && noStick() && footFree()) { if (!walking && started) setWalking(true); if (roam) roam.free = false; }\n");
    // the camera keeps its own direction while the stick leads
    t = swap(t, 'const want = fall ? fall.yaw : roam ? roam.yaw : dirAt(S.s);', 'const want = fall ? fall.yaw : roam ? (roam.free && !flight.air && !foot.swing ? heading : roam.yaw) : dirAt(S.s), was = heading;');
    t = swap(t, 'dt * (roam ? 7 : 1.4 + curSpeed * 0.25));', 'dt * (foot.swing ? 3.2 : roam ? 7 : 1.4 + curSpeed * 0.25));\n  const held = !turns() && mode === \'hike\' && !fall && (flight.air || cfg.view !== \'first\'); if (held) { yawOff -= heading - was; yawOff = Math.atan2(Math.sin(yawOff), Math.cos(yawOff)); }      // switched off: the picture keeps its direction, whoever turns');
    t = swap(t, 'if (flight.flying && !drag) {', 'if (flight.flying && !drag && !held) {'); t = swap(t, 'if (walking && !flight.flying && !drag && Math.abs', "// a view that was turned aside comes round behind you again while you walk by yourself, as it does with the stick. It stayed where it was for good (AT-41)\n  if (walking && !held && !roam && !flight.air && !drag && mode === 'hike' && !foot.mine && t - Math.max(foot.look, lastInput) > 2.5) { const e = Math.atan2(Math.sin(yawOff), Math.cos(yawOff)); yawOff = Math.abs(e) < 0.02 ? e : e - Math.sign(e) * Math.min(1, Math.abs(e) * 2) * Math.min(Math.abs(e), dt * 1.2); }\n  if (walking && !held && !flight.flying && !drag && Math.abs");
    t = swap(t, 'clamp(roam ? roam.slope || 0 :', 'clamp(roam ? (roam.slope || 0) * (roam.free ? (walking ? Math.cos(roam.yaw - heading) : 0) : 1) :');
    t = swap(t, ': heading + Math.PI;\n    playerYaw = playerYaw === null', ': (roam?.free ? roam.yaw : heading) + Math.PI;\n    playerYaw = playerYaw === null');
    t = swap(t, 'Math.cos(wantYaw - playerYaw)) * Math.min(1, dt * 4);', 'Math.cos(wantYaw - playerYaw)) * Math.min(1, dt * (roam?.free ? 12 : 4));');
    // off the trail: no edge of the world, trees and walls are solid, and a cliff stops you unless you run at it
    t = swap(t, '  curSpeed = base * paceNow() * runK;\n  const step = curSpeed * dt, nx = x + fx * step, nz = z + fz * step, n = nearest(nx, nz, 320);', '  curSpeed = base * (foot.mine ? 1 : paceNow()) * runK;\n  const step = curSpeed * dt, [nx, nz] = birdNow() ? [x + fx * step, z + fz * step] : footSolid(x + fx * step, z + fz * step), n = nearest(nx, nz, 320); roam.d = n ? n.d : 999; if (roam.d > 2.5) roam.out = n?.s;');
    t = swap(t, "if (!n || n.d > 220) { setWalking(false); toast('The woods close in', 'too thick to go further. Head back toward the trail (↩ Trail)', 5); return; }", "if (!n || n.d > 220) { if (S.offS === undefined && !S.visit && !S.fest) { S.offS = S.s; S.offT = S.offD = 0; } S.offT = (S.offT || 0) + dt; S.offD = (S.offD || 0) + step; roam.x = nx; roam.z = nz; const q = base > 0 ? step / (base * runK) / 3600 : 0; S.offMi += step; S.walkSec += dt; S.hikerSec += q * 3600; if (q > 0) addHours(q); healthTick(q); if (S.mode !== 'peaceful') { U.walk(S, step / D.MI * 1.3, g, tempNow, S.wet || 0); S.energy = Math.max(0, S.energy - q * 10 * U.drainFactor(S)); } phase += dt * Math.min(2.5, 1.25 + curSpeed * 0.28) * Math.PI; if (Math.floor(phase / Math.PI) !== advance.k) { advance.k = Math.floor(phase / Math.PI); if (!swimOn) audio.step(false, clamp(wade.depth * 5, 0, 1), ATM.uSnow.value, running); } return; }");
    t = swap(t, 'const runK = running ? 1.6 : 1;', 'const runK = foot.mine ? foot.v / 1.23 : running ? 1.6 : 1;');
    // one hike, one set of books
    t = swap(t, '  roam.x = nx; roam.z = nz; S.s = clamp(n.s, 0, D.TOTAL_M);\n', '  if (footTrail(dt, nx, nz, n, step)) return;\n  roam.x = nx; roam.z = nz; S.s = clamp(n.s, 0, D.TOTAL_M);\n');
    t = swap(t, '  if (carNear(dt)) { curSpeed = 0; return; }\n  if (roam) return roamWalk(dt);', '  if (!foot.step && carNear(dt)) { curSpeed = 0; return; }\n  if (roam && !foot.step) return roamWalk(dt);');
    t = swap(t, 'pal = hikers?.pair.partner(); curSpeed =', 'pal = foot.step ? null : hikers?.pair.partner(); curSpeed =');
    t = swap(t, 'const go = curSpeed * dt / D.stretchAt(S.s);', 'const go = foot.step || curSpeed * dt / D.stretchAt(S.s);');
    t = swap(t, ' : base > 0 ? moved / (base * runK) : 0;      // a slower walk', ' : base > 0 ? (foot.step ? Math.max(dt, moved / (base * runK)) : moved / (base * runK)) : 0;      // a slower walk');
    t = swap(t, 'function backToPath() { farOut = 0;', 'function backToPath() { farOut = 0; if (S.offS !== undefined && !S.visit) { S.s = S.offS; delete S.offS; }');
    t = swap(t, 'setWalking(false); noRoam(); S.s = s;', 'setWalking(false); noRoam(); delete S.offS; delete S.owe; S.s = s;');
    t = swap(t, '  S.back = !S.back;\n  const d = dir();', '  S.back = !S.back; delete S.owe;\n  const d = dir();');
    t = swap(t, 'if (n.d < 0.9 && !steerIn() && roam.t > 1.5) endRoam(n);', 'if (n.d < 0.9 && !foot.mine && !roam.free && !steerL && !steerR && roam.t > 1.5) endRoam(n);');
    t = swap(t, /  if \(!afloat && drop1 > [\d.]+ && drop4 > [\d.]+\) return startFall\(fx, fz, h0\);/, "  if (!afloat && drop1 > 1 && drop4 > 4.3 && (foot.mine ? foot.s < 0.5 : noStick() && !beastNow())) { foot.mine = false; running = !!foot.keepRun; setWalking(false); if (t - foot.edge > 3) { foot.edge = t; toast('⚠️ Cliff edge', 'one more step and you fall', 3); } return; }\n  if (!afloat && drop1 > 1 && drop4 > 4.3) return startFall(fx, fz, h0);");
    t = swap(t, /cineK = 0; toast\(why \|\| [^\n]*?'steer ◀ ▶ to explore · ↩ Trail leads you back', 5\);/, "cineK = 0; if (why || !foot.told) { toast(why || 'Walk anywhere you like', '▶ Walk or ↩ Trail brings you back to the path', 5); if (!why) foot.told = 1; }");
    // far from the path on foot is fine now, not only for birds
    t = swap(t, 'if (roam && farOut && !bird) return backToPath(); if (!roam || !bird) { farOut = 0; return; }', 'if (!roam) { farOut = 0; return; }');
    // the Walk button is the auto walk: from the woods it finds the path first
    // it goes the way you look, but not when you have only just come out of the woods (roam.out = where): then the hike goes on as before. Coming back from a camp a little further on used to turn the whole hike round (AT-40)
    t = swap(t, "  walking = v && mode === 'hike';\n", "  if (v && mode === 'hike' && roam && !foot.mine && !flight.air && !roam.drunk) { const n = nearest(roam.x, roam.z, 400); roam.free = false; foot.camp = null; if (!n || n.d > 212) { backToPath(); toast('Back on the trail', 'you were a long way out', 4); } else if (n.d < 0.9) { const home = roam.out !== undefined && Math.abs(n.s - roam.out) < 15; roam.yaw = !home && Math.abs(Math.atan2(Math.sin(heading + yawOff - dirAt(n.s)), Math.cos(heading + yawOff - dirAt(n.s)))) > 1.75 ? dirAt(n.s) + Math.PI : dirAt(n.s); S.s = n.s; endRoam(n); } else roam.auto = true; }\n  walking = v && mode === 'hike';\n");
    // your own camp stands while you walk about it
    t = swap(t, "if (active?.wild) { if (mode !== 'hike') return; strikeCamp(); }", "if (active?.wild) { if (mode !== 'hike' || strolling()) return; strikeCamp(); }");
    t = swap(t, 'const off = home || (', 'const off = home || (strolling() && !!active.wild) || (');
    t = swap(t, '    <button data-act="pass">🎒 Pack up</button></div>`;', '    <button data-act="stroll">🚶 Walk around</button><button data-act="pass">🎒 Pack up</button></div>`;');
    t = swap(t, '    <button data-act="pass">🥾 ${S.water', '    <button data-act="stroll">🚶 Walk around</button><button data-act="pass">🥾 ${S.water');
    t = swap(t, "  if (act === 'fire') { fireChat(); return; }", "  if (act === 'stroll') return stroll();\n  if (act === 'full') return arrivePanel();\n  if (act === 'usePrivy') { const pv = privyNear(); if (!pv) return stroll(); show('arrive', false); bathStart(stroll); usePrivy(pv); return; }\n  if (act === 'fire') { fireChat(); return; }");
    t = swap(t, '  { const te = trail.tapTown(ray);', '  if (footTap()) return;\n  { const te = trail.tapTown(ray);');
    t = swap(t, "if (roam) { const n = nearest(roam.x, roam.z, 400); $('next')", "if (roam && !(roam.free && (roam.d ?? 9) < 2.5)) { const n = nearest(roam.x, roam.z, 400); $('next')");
    // walking by the stick is no reason not to turn into an animal, visit somebody or tap a hiker
    t = swap(t, "canGo: () => !camp && !S.fest && (!roam || birdNow()) && (mode", "canGo: () => !camp && !S.fest && !fall && !rescue && !bath && !townWalk && (mode");
    t = swap(t, /if \(!beastNow\(\) && !watchNow\(\) && !roam\) \{/g, 'if (!beastNow() && !watchNow() && nearPath()) {');
    // people and animals are there beside the path too, however you walk
    t = swap(t, "(mode === 'hike' || mode === 'event') && !roam && !fall", "(mode === 'hike' || mode === 'event') && (nearPath() || roam.free && (roam.d ?? 99) < 45) && (!fall || fall.bonk)");
    t = swap(t, "started && mode === 'hike' && !roam && !trailerOn", "started && mode === 'hike' && nearPath() && !trailerOn");
    // keys: W A S D walk where you look, Space is the auto walk
    t = swap(t, "(e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowUp') && !e.repeat", "(e.code === 'Space' || !keysWalk() && !flight.air && (e.code === 'KeyW' || e.code === 'ArrowUp')) && !e.repeat"); t = swap(t, "(e.code === 'KeyS' || e.code === 'ArrowDown') && !e.repeat", "(e.code === 'KeyX' || !keysWalk() && !flight.air && (e.code === 'KeyS' || e.code === 'ArrowDown')) && !e.repeat");
    t = swap(t, "const steerIn = () => (steerL || keys.KeyA ? 1 : 0) - (steerR || keys.KeyD ? 1 : 0);", "const steerIn = () => { const k = keysWalk() || flight.air; return (steerL || k && keys.KeyA ? 1 : 0) - (steerR || k && keys.KeyD ? 1 : 0); };");
    // the arrows are W A S D too: a direction pad sends arrows (owner, on his Steam Deck, 2027-01-01). Q and E turn the view
    t = swap(t, "const keys = {};", "const keys = {}, WASD = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD' };"); t = swap(t, "keys[e.code] = true; if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') lastInput = t;", "keys[WASD[e.code] || e.code] = true; if (WASD[e.code] || e.code === 'KeyQ' || e.code === 'KeyE') lastInput = t;"); t = swap(t, "addEventListener('keyup', (e) => keys[e.code] = false);", "addEventListener('keyup', (e) => keys[WASD[e.code] || e.code] = false);");
    t = swap(t, "if (keys.ArrowLeft) yawOff += dt * 1.8;", "if (keys.KeyQ || keys.KeyA && !keysWalk() && !flight.air) { yawOff += dt * 1.8; lastInput = t; }"); t = swap(t, "if (keys.ArrowRight) yawOff -= dt * 1.8;", "if (keys.KeyE || keys.KeyD && !keysWalk() && !flight.air) { yawOff -= dt * 1.8; lastInput = t; }");
    t = swap(t, "(e.code === 'KeyR' || e.code === 'ShiftLeft') && !e.repeat && mode === 'hike') { ", "e.code === 'KeyR' && !e.repeat && mode === 'hike') { if (gaitNext()) return; ");
    t = swap(t, "return flyDo('boost'); setRunning(!running);", "return flyDo('boost'); if (gaitNext()) return; setRunning(!running);");
    t = swap(t, "  $('runBtn').classList.toggle('on', running);", "  if (!running) foot.gait = 0; gaitShow();");
    return swap(t, "'leave the trail with ◀ ▶ and look around'", "'walk a little way off the trail and look around'");
  },
  'tutorial.js': (t) => {
    // the control stick has a step of its own, with a try, and the last word is that everything can be moved, sized and switched off (owner, 2026-12-31)
    t = swap(t, /    \{ t: '🌲 Leave the trail', at: \['#stL', '#stR', '#bathBtn'\], say: `Hold ◀ or ▶ to step off the trail and explore(?: the woods)?\. A <b>↩ Trail<\/b> button brings you back\./, "    ...(box('#stick') || !coarse ? [{ t: coarse ? '🕹️ The control stick' : '🚶 Walk anywhere', at: ['#stick'], free: true, say: (coarse ? 'Put your thumb on the stick and push: your hiker walks that way, on the trail or off it. A <b>light push walks</b>, a <b>full push runs</b>, and pulling <b>well past the edge sprints</b>.' : '<b>W A S D</b> walk you anywhere, on the trail or off it. Hold <b>Shift</b> to run; tap Shift twice and hold it to sprint. The arrow keys work too.') + (coarse ? ' Don’t want the stick? Turn it off in ☰, then <b>🎛️ Screen</b>.' : ' Want a stick for the mouse? Turn it on in ☰, then <b>🎛️ Screen</b>.'), todo: coarse ? 'Try it: push the stick' : 'Try it: hold W', keys: /^(Key[WASD]|Shift\\w+)$/, begin: X.stop, ok: X.walking, linger: 2600 }] : []),\n    { t: '🌲 Leave the trail', at: ['#stL', '#stR', '#bathBtn'], begin: X.stop, say: `${box('#stick') ? 'You can walk into the woods anywhere.' : coarse ? 'Hold ◀ or ▶ to walk off the trail and explore. (The control stick is off: ☰, then <b>🎛️ Screen</b>, turns it on.)' : 'W A S D take you off the trail, anywhere you like.'} <b>▶ Walk</b> is the auto walk: it follows the trail, and finds the way back to it from the woods.");
    t = swap(t, "${k('Keys: A D')}`", '`'); t = swap(t, 'Keys: ← →', 'Keys: Q E'); t = swap(t, 'keys: /^Arrow(Left|Right)$/', 'keys: /^Key[QE]$/'); t = swap(t, "${k('Key: W or Space')}", "${k('Key: Space')}"); t = swap(t, "keys: /^(KeyW|Space|ArrowUp)$/", "keys: /^Space$/"); t = swap(t, 'Keys: S turn, R run', 'Keys: X turn, R run');
    t = swap(t, "return r.width > 2 && r.height > 2 ? r : null;", "return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' ? r : null;");      // nothing points at a button the player has hidden
    return swap(t, "    { t: '🥾 That’s it!',", "    { t: '✥ Make the screen yours', at: ['#menuBtn'], say: 'Buttons and bars can be bigger or smaller, and you can put them anywhere. Open ☰, then <b>🎛️ Screen</b>: slide <b>Size of buttons and bars</b>, or tap <b>✥ Move or hide buttons</b> to drag each one where you want it, or hide the ones you never use. <b>Reset to default</b> puts everything back.' },\n    { t: '🐞 Something wrong?', at: ['#menuBtn'], say: 'If anything is broken, confusing or missing, please tell us: reports from hikers like you are how the game gets better. Open ☰, then <b>❓ Help</b>, and tap <b>🐞 Report a problem</b>. A picture of your screen goes along by itself, and the answer comes to you here in the game. Ideas are welcome too.' },\n    { t: '🥾 That’s it!',");
  }
});
export const walkPage = (swap, p) => { p = swap(p, 'Keys: W or Space walk, R or Shift run, S or ↓ turn around, A D steer off the trail,', 'Keys: W A S D walk anywhere, Space auto walk on the trail, hold Shift to run and tap it twice to sprint, R auto run, ↓ turn around,'); return p.replace(/Hold ◀ ▶ to leave the trail and explore[^.;]*[.;][^.<]*(?:cliffs|gators|edge)[^.<]*\./, 'The stick walks you anywhere, on or off the trail: a light push walks, a full push runs, well past the edge sprints. ☰ > Screen turns it off. Watch out for cliffs. ▶ Walk follows the trail by itself.'); };
