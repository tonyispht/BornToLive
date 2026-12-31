// Other players who fly as themselves (the developer, owner's wish 2026-12-31): their own hiker, in the air, in the flight poses of home. Others see them where they are, up to 400 m high.
// The room sends a place along the trail, metres beside it, a direction and a tenth of the height, twice a second or so. Between two messages they fly on by their own speed.
import * as THREE from 'three';
import { Person } from '@at/people/person.js';
import { modernise } from '@at/people/looks.js';
import { ready, prepare } from '@at/people/wardrobe.js';
import { flier, dress } from './born-air.js';
const FAR = 900, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, v) => { const u = cl((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
export function makeFlyers({ scene, groundH, drawnH, camera, label }) {
  const live = new Map();
  const free = (id) => { const o = live.get(id); if (!o) return; live.delete(id); o.p.group.removeFromParent(); try { o.p.dispose(); } catch { /* shared parts */ } if (o.tag) { o.tag.removeFromParent(); o.tag.material.map.dispose(); o.tag.material.dispose(); } };
  return { live, free,
    // spot(o, side): the point beside the trail, as in others.js
    tick(dt, list, you, spot) {
      const now = performance.now(), ids = new Set(); 
      for (const q of list) {
        if (you.hidden || !q.look) continue; const T = spot({ s: q.s, src: { d: 1 } }, q.o); if (Math.hypot(T.x - you.x, T.z - you.z) > FAR) continue; ids.add(q.id); let o = live.get(q.id);
        if (!o) { if (!ready(modernise(q.look))) { prepare(q.look); continue; } o = { src: q, p: new Person(q.look, { res: 256, skinRes: 512, pack: null }), f: flier(), pos: null, vel: new THREE.Vector3(), yaw: T.yaw + q.y, alt: q.v * 10, sig: '', at: now, pitch: 0, roll: 0, lean: 0, yr: 0 }; scene.add(o.p.group); live.set(q.id, o); }
        o.src = { ...q, sub: '', kind: 'player' }; const y = groundH(T.x, T.z) + q.v * 10, sig = q.s + '|' + q.o + '|' + q.v + '|' + q.y;
        if (!o.pos) { o.pos = new THREE.Vector3(T.x, y, T.z); o.goal = o.pos.clone(); }
        if (sig !== o.sig) { const gap = cl((now - o.at) / 1000, 0.2, 2.5), v = new THREE.Vector3(T.x, y, T.z).sub(o.goal).divideScalar(gap); if (v.length() > 320) { v.set(0, 0, 0); o.pos.set(T.x, y, T.z); } o.vel.lerp(v, o.sig ? 0.7 : 0); o.goal.set(T.x, y, T.z); o.sig = sig; o.at = now; o.to = T.yaw + q.y; } else if (now - o.at > 1300) o.vel.multiplyScalar(Math.exp(-dt * 3));
        const age = Math.min(1.2, (now - o.at) / 1000), k = 1 - Math.exp(-dt * 3.2), tx = o.goal.x + o.vel.x * age, ty = o.goal.y + o.vel.y * age, tz = o.goal.z + o.vel.z * age, x0 = o.pos.x, y0 = o.pos.y, z0 = o.pos.z; o.pos.x += o.vel.x * dt + (tx - o.pos.x - o.vel.x * dt) * k; o.pos.y += o.vel.y * dt + (ty - o.pos.y - o.vel.y * dt) * k; o.pos.z += o.vel.z * dt + (tz - o.pos.z - o.vel.z * dt) * k;
        const g = drawnH(o.pos.x, o.pos.z), up = q.v > 0.02; if (o.pos.y < g || !up) o.pos.y += (g - o.pos.y) * (o.pos.y < g ? 1 : k); const hv = dt > 0 ? Math.hypot(o.pos.x - x0, o.pos.z - z0) / dt : 0, vy = dt > 0 ? (o.pos.y - y0) / dt : 0; o.hv = (o.hv || 0) + (hv - (o.hv || 0)) * Math.min(1, dt * 4); o.vy = (o.vy || 0) + (vy - (o.vy || 0)) * Math.min(1, dt * 4); const sp = Math.hypot(o.hv, o.vy);
        const want = o.hv > 6 ? Math.atan2(o.vel.x, o.vel.z) : o.to, d = wrap(want - o.yaw), was = o.yaw; o.yaw += d * Math.min(1, dt * 4); const u = o.hv > 6 && dt > 0 ? cl((o.yaw - was) / dt / 1.15, -1, 1) : 0; o.yr += (u - o.yr) * (1 - Math.exp(-dt * 2.3)); const L = cl(u * 0.6 + (u - o.yr) * 0.75, -1, 1), fw = ss(1.2, 7, o.hv); o.lean += (L - o.lean) * (1 - Math.exp(-dt * 6)); o.roll += (-o.lean * (0.7 + 0.3 * ss(16, 30, sp)) * fw - o.roll) * (1 - Math.exp(-dt * 6)); o.pitch += ((sp > 1 ? Math.asin(cl(o.vy / sp, -1, 1)) * fw * 0.9 : 0) - o.pitch) * (1 - Math.exp(-dt * 3));
        o.p.group.position.copy(o.pos); o.p.group.rotation.set(0, o.yaw, 0); o.p.update(dt, { speed: up ? 0 : Math.min(3, o.hv) }); o.f.feed(dt, { up, hv: o.hv, sp, pitch: o.pitch, roll: o.roll, lean: o.lean }); dress(o.p, o.f, dt);
        if (o.text !== q.name + '||' + !!q.donor) { label(o); o.text = q.name + '||' + !!q.donor; } const cd = camera.position.distanceTo(o.pos), s = Math.min(6, Math.max(0.55, cd * 0.075)); o.tag.position.set(o.pos.x, o.pos.y + 2.1 + s * 0.24, o.pos.z); o.tag.scale.set(s * 2.5, s * 0.625, 1); o.tag.material.opacity = Math.min(1, (FAR - cd) / 80);
      }
      for (const id of [...live.keys()]) if (!ids.has(id)) free(id);
    } };
}
