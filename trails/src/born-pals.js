// The player's own other characters, hiking along (owner, 2026-12-30: "The other created characters should be able to join the hiker on their hike as an NPC").
// Who comes is chosen by the fire or in the trail's menu (pals.js). On the path they walk a few steps ahead, two by two, at your pace; off the path they stay at your side;
// when you stop they stop and turn to you; at a shelter or your own camp they sit down round the fire. They are drawn with the trail's own hiker, made from the same sliders.
import * as THREE from 'three';
import { importBuild, modernise, randomHiker } from '@at/people/looks.js';
import { hiker, built } from '@at/people/crowd.js';
import { shod } from './born-hike.js';
import { seatLog } from '@at/sitting.js';

const H = globalThis.__btl, hash = (t) => { let h = 7; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// crowd.js asks here for anybody whose id starts with pal:
H.palSpec = (id) => { const c = H.pals.get(id.slice(4)), any = randomHiker(100 + hash(id) % 9000); try { const r = importBuild(c.s), look = modernise(shod(r.look || r, JSON.parse(c.s))); look.tattoos ||= []; return { look, pack: any.pack }; } catch (e) { console.warn('pal', e); return any; } };

const SAY = {
  walk: ['Listen. Nothing but birds.', 'Who packed this bag? Oh. I did.', 'One more mile, then snacks.', 'I could do this for a thousand miles.', 'My knees have opinions about that last hill.', 'Did you see that ridge back there?', 'Tell me when you want to stop. I will pretend it was your idea.', 'This is better than any Monday.', 'I smell pine. Or is that me?', 'Remember when we were just sitting by that fire?'],
  rain: ['It is only water.', 'I am wet in places I did not know I had.', 'Rain on leaves. Best sound there is.'],
  night: ['Look up. All those stars.', 'What was that? A mouse. Definitely a mouse.', 'Stay close, will you?'],
  camp: ['Move over, the smoke follows me.', 'Boots off. Best part of the day.', 'What is for dinner?', 'No roof, no clock. I like it here.', 'Good miles today.'],
  hello: ['Hey! Right behind you. Well, right in front of you.', 'All good here. You?', 'Glad you asked me along.', 'High five. No, higher.']
}, pick = (l) => l[Math.floor(Math.random() * l.length)];
const AHEAD = [4.4, 5.9, 8.2, 9.7], SIDE = [[1.5, 1.4], [1.3, -1.5], [3.1, 2.1], [2.9, -2.2]], V = new THREE.Vector3(), P0 = {}, A = {}, B = {};

export function makePals(X) {      // X: scene, D, groundH, S, dir, standing(x, z, r), toast
  const live = new Map(), { D, scene, groundH } = X; let wasX = null, wasZ = 0, vp = 0, talk = 20, build = 0, wx = 0, wz = 0, wy = 0;
  const drop = (id) => { const w = live.get(id); if (!w) return; up(w); w.p.group.removeFromParent(); live.delete(id); };
  const up = (w) => { w.log?.dispose(); w.log = w.seat = null; w.p.gait.sit = 0; w.p.stow(false); };
  // solid things off the path: trees and rocks
  const solid = (w, x, z) => { if (!w.L || Math.hypot(x - w.lx, z - w.lz) > 2.5) { w.lx = x; w.lz = z; w.L = X.standing(x, z, 5) || []; } for (const q of w.L) { const r = Math.min(q.r, 0.9) + 0.28, dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { x = q.x + dx / d * r; z = q.z + dz / d * r; } } return [x, z]; };
  // a place by the fire: a good step from everybody else, from you and from your tent
  function seats(c, you) {
    const f = V.copy(c.fire.position); if (c.fire.parent && c.fire.parent !== scene) c.fire.parent.localToWorld(f); const fx = f.x, fz = f.z, taken = [...(c.social?.places?.() || []), ...(c.orbit?.seat ? [c.orbit.seat] : []), ...(c.seat ? [c.seat] : []), you].filter((q) => q && isFinite(q.x)), site = c.wild ? c.site : null;
    for (const w of live.values()) { let b = null; for (const r of [1.95, 2.5]) for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2 + hash(w.id) % 7 * 0.1, x = fx + Math.cos(a) * r, z = fz + Math.sin(a) * r; let m = Math.min(1.6, ...taken.map((q) => Math.hypot(q.x - x, q.z - z))); if (site) m = Math.min(m, Math.hypot(site.x - x, site.z - z) - 1); if (Math.abs(groundH(x, z) - groundH(fx, fz)) > 0.5) m -= 0.6; m -= (r - 1.95) * 0.5; if (!b || m > b.m) b = { m, x, z, yaw: Math.atan2(fx - x, fz - z) }; } w.seat = b; taken.push(b); }
  }
  let camp = null;
  /* o: { on, roam, camp (the shelter or camp you have stopped at), x, z, night, rain, far (how much faster than real) } */
  function tick(dt, o) {
    const S = X.S(), want = o.on ? H.pals.on().map((c) => 'pal:' + c.id) : []; for (const id of [...live.keys()]) if (!want.includes(id)) drop(id); if (!want.length) { wasX = null; camp = null; return; }
    const jump = wasX === null || Math.hypot(o.x - wasX, o.z - wasZ) > 25, mx = jump ? 0 : o.x - wasX, mz = jump ? 0 : o.z - wasZ; wasX = o.x; wasZ = o.z; if (dt > 0) vp += (Math.hypot(mx, mz) / dt - vp) * Math.min(1, dt * 6);
    if (o.roam && (vp > 0.25 || !wy && !wx)) { wx = -Math.sin(o.roam.yaw); wz = -Math.cos(o.roam.yaw); wy = 1; } build -= dt;
    if (camp !== o.camp) { for (const w of live.values()) up(w); camp = o.camp; if (camp) camp.palsAt = 0; } if (camp && camp.palsAt !== want.length && live.size === want.length) { for (const w of live.values()) up(w); seats(camp, { x: o.x, z: o.z }); camp.palsAt = want.length; }
    const d = X.dir(), n0 = S.tram?.length || 0;
    // led by the stick on a boardwalk: nobody walks beside you in the bog, they go ahead on the boards, whichever way you walk (AT-51)
    let boards = false, back = d; if (o.roam && D.lane(S.s, 2) < 1.2) { D.pathPos(S.s, P0); boards = Math.hypot(o.x - P0.x, o.z - P0.z) < 2.5; D.pathPos(Math.max(0, S.s - 2), A); D.pathPos(Math.min(D.TOTAL_M, S.s + 2), B); back = (B.x - A.x) * wx + (B.z - A.z) * wz < 0 ? -1 : 1; }
    want.forEach((id, i) => {
      // where this one belongs
      let gx, gz, gy; if (o.roam && !boards) { const [f, s] = SIDE[i % 4]; gx = o.x + wx * f - wz * s; gz = o.z + wz * f + wx * s; gy = Math.atan2(wx, wz); } else { const e = o.roam ? back : d, s = Math.max(1, Math.min(D.TOTAL_M - 1, S.s + e * (n0 ? 5.6 + (n0 + i) * 2.7 : AHEAD[i % 4]) / D.stretchAt(S.s, 10))); D.pathPos(s, P0); D.pathPos(Math.max(0, s - 2), A); D.pathPos(Math.min(D.TOTAL_M, s + 2), B); const l = Math.hypot(B.x - A.x, B.z - A.z) || 1, ux = (B.x - A.x) / l * e, uz = (B.z - A.z) / l * e, off = D.lane(s, i % 2 ? -0.75 : 0.75); gx = P0.x - uz * off; gz = P0.z + ux * off; gy = Math.atan2(ux, uz); }
      let w = live.get(id); if (!w) { if (build > 0 && !built(id)) return; build = 0.7; const p = hiker(id); w = { id, p, x: gx, z: gz, yaw: gy, vx: 0, vz: 0, gx, gz, gvx: 0, gvz: 0, rest: 9, go: 0, wave: 0, ph: hash(id) % 7 }; scene.add(p.group); live.set(id, w); p.stow(false); p.gait.sit = 0; }
      const seat = camp && w.seat; if (seat) { gx = seat.x; gz = seat.z; }
      if (jump || Math.hypot(gx - w.x, gz - w.z) > 45) { w.x = gx; w.z = gz; w.vx = w.vz = w.gvx = w.gvz = 0; w.yaw = seat ? seat.yaw : gy; }
      else if (dt > 0) { const q = Math.min(1, dt * 6), kx = (gx - w.gx) / dt, kz = (gz - w.gz) / dt; if (Math.hypot(kx, kz) < 60) { w.gvx += (kx - w.gvx) * q; w.gvz += (kz - w.gvz) * q; } else w.gvx = w.gvz = 0; }
      w.gx = gx; w.gz = gz; const dx = gx - w.x, dz = gz - w.z, gap = Math.hypot(dx, dz), gv = seat ? 0 : Math.hypot(w.gvx, w.gvz), moving = vp > 0.25 && !seat;
      if (moving || gap > (seat ? 0.12 : 1.7)) w.go = 1; else if (gap < (seat ? 0.08 : 0.5) || (!seat && w.go && vp < 0.1 && gap < 1.1)) w.go = 0;
      let tx = 0, tz = 0; if (w.go) { const cap = seat ? 1.5 : 2.6, c = Math.min(cap, gap * 1.5) / (gap || 1); tx = (moving ? w.gvx : 0) + dx * c; tz = (moving ? w.gvz : 0) + dz * c; if (seat && gap < 0.3) { tx = dx * 4; tz = dz * 4; } if (moving && gv > 0.3 && tx * w.gvx + tz * w.gvz < 0) tx = tz = 0; }
      const e = Math.min(1, dt * (gv > 6 ? 14 : 6)); w.vx += (tx - w.vx) * e; w.vz += (tz - w.vz) * e; let nx = w.x + w.vx * dt, nz = w.z + w.vz * dt; if (o.roam || seat) [nx, nz] = solid(w, nx, nz);
      if (!seat && !moving) for (const q of [o, ...[...live.values()].filter((q) => q !== w)]) { const ax = nx - q.x, az = nz - q.z, l = Math.hypot(ax, az), r = 0.75; if (l < r && l > 1e-4) { nx += ax / l * (r - l) * Math.min(1, dt * 4); nz += az / l * (r - l) * Math.min(1, dt * 4); } }
      w.x = nx; w.z = nz; const v = Math.hypot(w.vx, w.vz), pace = v < 0.14 ? 0 : Math.min(v, 6); w.rest = pace ? 0 : w.rest + dt; const sits = !!seat && !pace && gap < 0.3, face = sits ? seat.yaw : pace ? Math.atan2(w.vx, w.vz) : w.rest > 0.7 ? Math.atan2(o.x - w.x, o.z - w.z) : w.yaw; w.yaw += turn(face - w.yaw) * Math.min(1, dt * (pace > 0.5 ? 7 : 3.5));
      if (sits && !w.log) { w.log = seatLog(scene, { x: seat.x, y: groundH(seat.x, seat.z), z: seat.z, yaw: seat.yaw }, w.p.height); } if (seat && gap < 2) w.p.stow(true); w.wave = Math.max(0, w.wave - dt);
      const G = w.p.group; G.position.set(w.x, groundH(w.x, w.z), w.z); G.rotation.y = w.yaw; w.p.update(dt, { speed: pace, run: pace > 3.2, grade: pace && !o.roam ? D.gradeAt(S.s) * d : 0, load: seat ? 0 : 0.3, sit: sits ? 1 : 0, cheer: w.wave > 0.8 ? 0.7 : 0, talk: !pace && Math.sin(performance.now() / 1500 + w.ph) > 0.35 });
    });
    const mi = Math.hypot(mx, mz) / D.MI; if (mi > 0 && mi < 0.05 && !S.visit) { const m = (S.palMi ||= {}); for (const id of want) m[id.slice(4)] = (m[id.slice(4)] || 0) + mi; }
    if ((talk -= dt) < 0 && live.size && (vp > 0.3 || camp)) { talk = 60 + Math.random() * 90; const c = H.pals.get(pick([...live.keys()]).slice(4)); if (c) X.toast('“' + pick(camp ? SAY.camp : o.rain > 0.3 && Math.random() < 0.7 ? SAY.rain : o.night > 0.6 && Math.random() < 0.7 ? SAY.night : SAY.walk) + '”', c.n, 5); }
  }
  // near(position, height, metres): is this one under the finger?
  function tap(near) { for (const w of live.values()) if (near(w.p.group.position, 1, 30)) { const c = H.pals.get(w.id.slice(4)); if (!c) return false; w.wave = 3; H.pals.talk(c, pick(SAY.hello), X.S().palMi?.[c.id] || 0); return true; } return false; }
  return { tick, tap, folk: () => [...live.values()].map((w) => w.p.group), live };
}
