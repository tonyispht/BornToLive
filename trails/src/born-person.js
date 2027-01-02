// The player on the trail: Born To Live's own character, walking the way the trail games walk.
// The trail's hiker (Person) is still built, but its skin, hair and clothes are never drawn. It gives the movement (walking, poles, sitting, swimming,
// cooking), the backpack, the poles and the headlamp. Born To Live's body then follows it, joint by joint, with its own skin, clothes, hair and physics.
// Both bodies come from MakeHuman and share its rest pose, so a joint turned on one is the same turn on the other.
import * as THREE from 'three';
import { Person } from '@at/people/person.js';
import { ATM, atmo } from '@at/sky.js';
import { Fall } from './born-fall.js';
import { Rain } from './born-rain.js';
import { Brolly } from './born-brolly.js';
import { HeadNet } from './born-net.js';

const H = globalThis.__btl, A = H.app, { Idle, Move, Char, Stage, Human, Poses, S } = A;
const Q4 = THREE.Quaternion, V3 = THREE.Vector3, M4 = THREE.Matrix4, SIDES = ['L', 'R'], ONE = new Q4(), m2 = new M4(), UP = new V3(0, 1, 0);
let now = null;                                  // whoever is wearing the body at the moment
export const wearer = () => now;

/* ---------- the materials join the trail's weather, haze and shade ---------- */
const ENV = []; let envK = -1;
export function join(m) {
  if (!m || m.userData.trail || !m.isMeshStandardMaterial) return; m.userData.trail = 1; m.fog = false;
  const inner = m.onBeforeCompile, key = m.customProgramCacheKey.call(m), air = {}; atmo(air, 'person-btl');
  m.onBeforeCompile = function (s, r) {
    inner.call(m, s, r);
    // both games have a uWet and a uGlow of their own: the character's get another name
    for (const k of Object.keys(ATM)) if (s.uniforms[k]) { const re = new RegExp('\\b' + k + '\\b', 'g'); s.uniforms['b_' + k] = s.uniforms[k]; delete s.uniforms[k]; s.vertexShader = s.vertexShader.replace(re, 'b_' + k); s.fragmentShader = s.fragmentShader.replace(re, 'b_' + k); }
    air.onBeforeCompile(s);
  };
  m.customProgramCacheKey = () => key + '|trail'; m.needsUpdate = true;
  if (!m.transparent) m.shadowSide = m.side === THREE.DoubleSide ? null : THREE.BackSide;
  if (H.env) { m.envMap = H.env; ENV.push([m, m.envMapIntensity ?? 1]); }
}
// the sky's own light on skin and cloth: strong at noon, nearly gone at night
function light() { const k = Math.round(H.envK * (1 - 0.93 * ATM.uNight.value) * (0.55 + 0.45 * Math.min(1, Math.max(0, ATM.uSunDir.value.y * 3))) * 50) / 50; if (k === envK) return; envK = k; for (const [m, i] of ENV) m.envMapIntensity = i * k; }

/* ---------- one skeleton follows the other ---------- */
const W = {}, REST = {}, T = new V3(), D = new V3(), B = new M4(), pq = new Q4(), qq = new Q4(), ax = new V3();
// how far Born To Live's resting pose is from the shared one, undone
function rests() { const m = new M4(); Human.bones.forEach((b, i) => { const e = Human.BM[i]; m.set(e[0], e[1], e[2], 0, e[4], e[5], e[6], 0, e[8], e[9], e[10], 0, 0, 0, 0, 1); REST[b[0]] = new Q4().setFromRotationMatrix(m).invert(); }); }
const turned = (P) => { const walk = (b, q) => { const w = (W[b.name] ||= new Q4()).multiplyQuaternions(q, b.quaternion); for (const c of b.children) if (c.isBone) walk(c, w); }; const r = P.skeleton.bones[0]; walk(r, ONE); return W; };
const rel = (their, ours) => new Q4().multiplyQuaternions(W[their] || ONE, REST[ours] || ONE);
// matrix k turns by q about the point a (in Born To Live's standing pose), which travels with matrix `on`
const hinge = (M, k, q, a, on) => { T.copy(a); if (on !== null) T.applyMatrix4(M[on]); return Idle.place(k, q, a, T); };
const asV = (a) => (a.isVector3 ? a : D.set(a[0], a[1], a[2]).clone());

function follow(P, M, st) {
  const Q = Move.Q, I = Idle.P; if (!Q || !I) return; turned(P); const k = Char.k, h = P.bones.hips, dy = P.piv.hips;
  // hips: turned and moved as the hiker's are, measured in this body's own size
  const v = P.piv, legs = (P.legs ??= v['thigh.L'].distanceTo(v['shin.L']) + v['shin.L'].distanceTo(v['foot.L'])), size = Math.max(0.8, Math.min(1.25, (Q.L.h.distanceTo(Q.L.kn) + Q.L.kn.distanceTo(Q.L.a)) * k / legs)); T.subVectors(h.position, dy).multiplyScalar(size / k); const pc = Q.pc; Idle.place(31, rel('hips', 'spine05'), pc, T.add(pc).clone());
  hinge(M, 0, rel('chest', 'spine01'), asV(I.chest), 31); hinge(M, 1, rel('neck', 'neck02'), asV(I.neck), 0); hinge(M, 2, rel('head', 'head'), asV(I.head), 1);
  for (const s of SIDES) {
    const a = Idle.hand[s], o = Idle.off[s], q = Q[s];
    hinge(M, o, rel('upperarm.' + s, 'upperarm01.' + s), a.S, 0); const qf = rel('forearm.' + s, 'lowerarm01.' + s), qh = rel('hand.' + s, 'wrist.' + s), E = a.E.clone().applyMatrix4(M[o]);
    const w = a.W.clone().sub(a.E).applyQuaternion(qf).add(E); ax.subVectors(w, E).normalize();
    // the forearm shares the twist of the hand along its length, as the two bones in it do
    pq.copy(qf).invert(); qq.multiplyQuaternions(qh, pq); let tw = 2 * Math.atan2(qq.x * ax.x + qq.y * ax.y + qq.z * ax.z, qq.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
    Idle.place(o + 1, new Q4().setFromAxisAngle(ax, tw * 0.28).multiply(qf), a.E, E); Idle.place(o + 2, new Q4().setFromAxisAngle(ax, tw * 0.7).multiply(qf), a.W, w); Idle.place(o + 3, qh, a.W, w);
    for (let f = 0; f < 5; f++) { const n = f + 1, i = f ? 1 : 2, x = `finger${n}-${i}.${s}`, y = `finger${n}-${i + 1}.${s}`; hinge(M, o + 4 + f, rel(x, x), a.a[f], o + 3); hinge(M, o + 9 + f, rel(y, y), a.b[f], o + 4 + f); }
    hinge(M, Move.TH[s], rel('thigh.' + s, 'upperleg01.' + s), q.h, 31); hinge(M, Move.SH[s], rel('shin.' + s, 'lowerleg01.' + s), q.kn, Move.TH[s]);
    hinge(M, Move.FT[s], rel('foot.' + s, 'foot.' + s), q.a, Move.SH[s]); hinge(M, Move.TO[s], rel('toes.' + s, 'foot.' + s), q.b, Move.FT[s]);
  }
  P.brolly?.arm(M);
  // The lower foot stands exactly as high as the hiker's does. Both are measured with the same soles, hung on each one's own ankles, so all that is
  // corrected is a difference in the length of the legs, and no bounce is added to the walk
  if (!st.swim && !st.air) {
    let theirs = 1e9, ours = 1e9;
    for (const s of SIDES) {
      const q = Q[s], f = M[Move.FT[s]].elements, o = M[Move.TO[s]].elements, turn = (e, u, v) => e[1] * (u.x - v.x) + e[5] * (u.y - v.y) + e[9] * (u.z - v.z), ankle = D.copy(q.a).applyMatrix4(M[Move.FT[s]]).y;
      const low = Math.min(turn(f, q.sole[0], q.a), turn(f, q.sole[1], q.a), turn(f, q.b, q.a) + turn(o, q.tip, q.b)), b = P.bones['foot.' + s]; b.updateWorldMatrix(true, false); T.setFromMatrixPosition(b.matrixWorld); P.rig.worldToLocal(T);
      theirs = Math.min(theirs, T.y - P.piv['foot.' + s].y + (q.a.y - Move.gy + low) * k); ours = Math.min(ours, ankle + low);
    }
    const off = theirs / k - (ours - Move.gy); if (Math.abs(off) < 12) for (let i = 0; i < M.length; i++) M[i].elements[13] += off;
  }
  // skirts and long coats keep clear of the legs where they are now
  const U = Idle.U, gown = Char.slots.outfit?.hasSkirt || Char.slots.bottom?.hasSkirt; U.uHang.value.set(0, 0, 0, gown ? 2 : 0); U.uKn.value.z = Math.min(1, (st.speed || 0) + (st.sit || 0)); SIDES.forEach((s, i) => { const q = Q[s]; [[q.h, Move.TH], [q.kn, Move.SH], [q.a, Move.FT]].forEach(([v, m], j) => { T.copy(v).applyMatrix4(M[m[s]]); U.uLg.value[i * 3 + j].set(T.x, T.y, T.z, q.rad[j]); }); });
}

// one frame of Born To Live's body on the hiker P: joints first, then hair, cloth, eyes and breath
export function wear(P, dt, st = {}) {
  light(); const v = st.speed || 0, F = (P.tumble ??= new Fall()); F.tick(P, dt, st); Move.m = 0; Move.p = null; Move.face = Move.to = 0; S.idle = 1;
  H.wear = (M) => {
    follow(P, M, st); if (F.on) F.wear(M); st.over?.(M);
    // hair, beard, skirts and soft parts feel how fast the hiker goes
    Move.speed = Math.min(v, 6) / Char.k; Move.m = Math.min(1, v / 1.2); Move.r = st.run ? 1 : 0; Move.ph = P.gait.phase;
  };
  if (dt > 0) Idle.step(Math.min(dt, 0.05)); else Idle.write(1, 0); H.wear = null; Move.m = 0;
  // a hike is long and slow: the beard only sways (the owner's wish, 2026-12-29). In a fall it may fly
  const calm = F.air > 0.05 ? 1 : st.run ? 0.55 : 0.45; for (const o of Idle.U.uBd.value) o.multiplyScalar(calm);
  F.after(); F.level(P);
}

export class BornPerson extends Person {
  constructor(look, opts = {}) {
    super(look, { ...opts, res: 128, skinRes: 128, div: 2, skinDiv: 8, once: true });
    this.born = true; this.take();
  }
  build() { super.build(); this.hush(); this.tall0 = this.height; if (now === this) { this.height = Char.H; this.fitGear(); } }
  // everything of the old hiker but the gear stays out of the picture
  hush() {
    const keep = new Set(); for (const g of [this.pack, this.straps, this.lampOn]) g?.traverse((o) => keep.add(o));
    this.rig.traverse((o) => { if (o.isMesh && !keep.has(o)) { o.visible = false; o.castShadow = false; } });
    if (this.phys) this.phys = null;
  }
  take() {
    if (now?.lent) { this.lent = now.lent; now.lent = null; } now = this; if (!Object.keys(REST).length) { if (Poses.now) Poses.leave(); rests(); }
    if (!this.lent) this.group.add(Stage.char); Stage.char.visible = true; Stage.char.traverse((o) => { if (o.isMesh) { for (const m of [].concat(o.material)) join(m); if (o === Char.slots.pack?.group[0]) o.visible = !this.pack; } });
    for (const o of Char.slots.pack?.group || []) o.visible = !this.pack;
    this.height = Char.H; this.fitGear(); this.update(0, {});
  }
  update(dt, st = {}) {
    super.update(dt, st); if (now !== this || this.lent) return; this.jig(dt, st); wear(this, dt, st); st.dt = dt; this.carry(st);
  }
  // dancing (dance.js): the poses of the club at home, over the body that stands here
  jig(dt, st) {
    const k = this.dk = (this.dk || 0) + ((st.dance ? 1 : 0) - (this.dk || 0)) * Math.min(1, dt * 5); if (st.dance) this.dm = st.dance; if (k < 0.01 || !this.dm) return;
    const { Act, Club } = A, [a, b, f] = Club.frame(this.dm, st.beat || 0), under = st.over; Act.set(a, b, f, 15); st.over = (M) => { under?.(M); const w = Act.w; Act.w = k; Act.wear(M, dt); Act.w = w; };
  }
  // How a part of this body has moved since it stood still, in the hiker's own space (metres, his ground). Everything carried goes by this, never by the
  // hidden hiker's bones: the body you see rises and sinks a little differently with each step to keep its feet on the ground.
  moved(k, out = new M4()) { const s = Char.k, y0 = Stage.char.position.y - this.rig.position.y; out.copy(Idle.M[k]); const e = out.elements; e[12] *= s; e[14] *= s; e[13] = e[13] * s + y0 - (e[5] * y0); e[12] -= e[4] * y0; e[14] -= e[6] * y0; return out; }
  // hang o (which sits on one of the hiker's bones) on part k of the body instead
  hangOn(o, bone, k, home) { const p = this.piv[bone], b = this.bones[bone]; o.matrixAutoUpdate = false; b.updateWorldMatrix(true, false); o.matrix.compose(home, o.quaternion, o.scale).premultiply(B.makeTranslation(p.x, p.y, p.z)).premultiply(this.moved(k, m2)); return b; }
  settle(o, b) { o.matrix.premultiply(this.rig.matrixWorld).premultiply(B.copy(b.matrixWorld).invert()); o.matrixWorldNeedsUpdate = true; }
  carry(st) {
    const F = this.tumble, off = F.on && (F.air > 0.05 || F.lie > 0.05), p = this.pack; this.rig.updateWorldMatrix(true, false);
    // in a fall the poles fly off, and once the hiker lies on the ground the pack has come off and lies beside them
    if (off || this.wasOff) { for (const m of this.poles?.meshes || []) m.visible = !off && !this.stowed; if (this.straps) this.straps.visible = !off && !this.stowed; } this.wasOff = off;
    if (p && p.parent === this.bones.spine3) { const b = this.hangOn(p, 'spine3', 0, p.position), w = off ? F.flat * F.flat * (3 - 2 * F.flat) : 0; if (w > 0) { p.matrix.decompose(T, pq, D); T.lerp(ax.set(0.72, this.footY + 0.04, -0.35), w); pq.slerp(qq.setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0.35)), w); p.matrix.compose(T, pq, D); } this.settle(p, b); }
    else if (p && p.parent === this.bones.hips) this.settle(p, this.hangOn(p, 'hips', 31, p.position));
    if (this.lampOn) this.settle(this.lampOn, this.hangOn(this.lampOn, 'head', 2, this.lampOn.position));
    this.buckle(); (this.rainwear ??= new Rain(this)).step(st.dt || 0, st); (this.net ??= new HeadNet(this)).step(); const u = (this.brolly ??= new Brolly(this)); u.step(st.dt || 0, st);
    // the hand that holds the umbrella has no pole
    { const h = u.a > 0.05 && u.last; if (this.poles && h !== this.noPole) { for (const [i, q] of SIDES.entries()) if (q === h || q === this.noPole) this.poles.meshes[i].visible = q !== h && !this.stowed; this.noPole = h; } else if (h && this.poles) this.poles.meshes[SIDES.indexOf(h)].visible = false; }
    if (!off && !(st.sit || st.squat || st.swim || st.selfie)) this.grip();
  }
  // the straps bend with this chest, waist and shoulders
  buckle() {
    const s = this.straps; if (!s) return; if (s.userData.own !== this.skeleton) { const L = this.skeleton.bones.map((b) => { const q = new THREE.Bone(); q.name = b.name; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; return q; }); s.skeleton = new THREE.Skeleton(L, this.skeleton.boneInverses.map((m) => m.clone())); s.userData.own = this.skeleton; }
    const C = {}, get = (k) => (C[k] ||= this.moved(k)); for (const q of s.skeleton.bones) {
      const n = q.name, d = n.slice(-1), v = this.piv[n], w = n === 'spine1' ? 0.35 : n === 'spine2' ? 0.7 : 0, k = /^(spine3|chest|clavicle|neck|head)/.test(n) ? 0 : /^(upperarm|forearm|hand|finger)/.test(n) ? Idle.off[d] : /^(thigh|shin|foot|toes)/.test(n) ? Move.TH[d] : 31;
      if (w) { const a = get(31).elements, b = get(0).elements, e = q.matrixWorld.elements; for (let i = 0; i < 16; i++) e[i] = a[i] * (1 - w) + b[i] * w; } else q.matrixWorld.copy(get(k));
      q.matrixWorld.multiply(B.makeTranslation(v.x, v.y, v.z)).premultiply(this.rig.matrixWorld);
    }
  }
  // both hands hold the poles where these hands are; the tips stay where they were planted
  grip() {
    const L = this.poles; if (!L || this.stowed) return; SIDES.forEach((s, i) => {
      const m = L.meshes[i], o = Idle.off[s] + 3; if (!m.visible) return; T.set(0, -L.len, 0).applyQuaternion(m.quaternion).add(m.position);
      D.copy(Idle.hand[s].W).applyMatrix4(Idle.M[o]).multiplyScalar(Char.k); D.y += Stage.char.position.y; D.add(ax.copy(this.gait.arm[s].grip).applyQuaternion(W['hand.' + s]));
      if (this.poleK) m.scale.y = Math.min(1.7, Math.max(0.7, D.distanceTo(T) / L.len)); m.position.copy(D); m.quaternion.setFromUnitVectors(UP, D.sub(T).normalize());
    });
  }
  // This body may be much taller, shorter, broader or slimmer than the hidden hiker, who stops growing earlier. Everything the hiker wears is moved and sized
  // from hip joint to hip joint and from shoulder to shoulder (owner, 2026-12-30: a very tall hiker wore the pack below the belt)
  size(k, y0) {
    const v = this.piv, S = Idle.hand.L.S, h = Move.Q?.L.h; if (!S || !h) return; const s0 = v['upperarm.L'], h0 = v['thigh.L'], cl = (x, a, b) => Math.min(b, Math.max(a, x));
    const hy = h.y * k + y0, sy = S.y * k + y0, ry = this.rs = cl((sy - hy) / (s0.y - h0.y), 0.6, 2), rx = cl(Math.abs(S.x) * k / Math.abs(s0.x), 0.7, 1.7), rz = (ry + rx) / 2, hz = (h.z + S.z) / 2 * k, hz0 = (h0.z + s0.z) / 2;
    const Y = (y) => hy + (y - h0.y) * ry, Z = this.toZ = (z) => hz + (z - hz0) * rz; this.hipY = Y(v.hips.y); this.neckY = Y(v.neck.y); this.chestY = Y(v.chest.y);
    const p = this.pack; if (p && (p.parent === this.bones.spine3 || p.parent === this.bones.hips)) { const b = v[p.parent === this.bones.hips ? 'hips' : 'spine3'], o = (p.userData.home0 ||= p.position.clone()); p.position.set(o.x * rx, Y(b.y + o.y) - b.y, Z(b.z + o.z) - b.z); p.scale.setScalar(ry); }
    const g = this.straps?.geometry; if (g) { const A = g.attributes.position, P = (g.userData.p0 ||= A.array.slice()); for (let i = 0; i < A.count; i++) A.setXYZ(i, P[i * 3] * rx, Y(P[i * 3 + 1]), Z(P[i * 3 + 2])); A.needsUpdate = true; }
    const l = this.lampOn, hd = asV(Idle.P.head); if (l) { const o = (l.userData.home0 ||= l.position.clone()), n = asV(Idle.P.head), rh = cl((Char.H - n.y * k) / (this.tall0 - v.head.y), 0.7, 1.6); l.position.set(o.x * rh, n.y * k + y0 - v.head.y + o.y * rh, n.z * k - v.head.z + o.z * rh); l.scale.setScalar(rh); void hd; }
    this.poleK = Math.abs(sy / s0.y - 1) > 0.04; this.fit = { ry: +ry.toFixed(3), rx: +rx.toFixed(3), hy: +hy.toFixed(3), hy0: +h0.y.toFixed(3), sy: +sy.toFixed(3), sy0: +s0.y.toFixed(3), H: Char.H, H0: this.tall0, head: [+(asV(Idle.P.head).y * k + y0).toFixed(3), +v.head.y.toFixed(3)] };
  }
  // The pack and its straps were cut for the hiker's body and clothes. Here they are moved to where this body's own back, chest and clothes are
  fitGear() {
    if (!Human.P) return; const k = Char.k, y0 = Char.off - this.rig.position.y; this.size(k, y0); if (!this.pack || !this.lay) return; const L = [], hipY = this.hipY, neckY = this.neckY, chestY = this.chestY, lay = this.lay, front = this.toZ(lay.front), part = Char.part, add = (V, N, n, ref) => { for (let i = 0; i < n; i++) { if (part && (ref ? part[ref[i * 3]] || part[ref[i * 3 + 1]] || part[ref[i * 3 + 2]] : part[i])) continue; const y = V[i * 3 + 1] * k + y0; if (y < hipY - 0.12 || y > neckY + 0.12) continue; L.push([V[i * 3] * k, y, V[i * 3 + 2] * k, N[i * 3], N[i * 3 + 1], N[i * 3 + 2], ref ? 0 : 1]); } };
    add(Human.P, Char.body.N, 13380); for (const c of ['utop', 'bottom', 'top', 'outfit', 'sash']) { const g = Char.slots[c]; if (g?.V && g.mesh?.N) add(g.V, g.mesh.N, g.n, g.ref); }
    let back = 9; for (const q of L) if (Math.abs(q[0]) < 0.09 && q[1] > hipY + 0.17 * lay.k * this.rs && q[1] < chestY + 0.05) back = Math.min(back, q[2]);
    if (back < 9) { const z = back + 0.014 - (this.pad || 0) - front; this.shift = z; if (Math.abs(z) < 0.2) this.pack.position.z += z; }
    const s = this.straps; if (!s) return; const G = s.geometry.attributes.position, n = G.count, R = new Map(), C = 0.03, id = (x, y, z) => Math.round(x / C) + ',' + Math.round(y / C) + ',' + Math.round(z / C);
    for (const q of L) { const i = id(q[0], q[1], q[2]); (R.get(i) || R.set(i, []).get(i)).push(q); }
    const D3 = new Float32Array(n * 3), mag = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      // straight out from the body under the strap, until it lies on whatever is worn there
      const x = G.getX(i), y = G.getY(i), z = G.getZ(i), N = []; let best = 1e9, q0 = null;
      for (let a = -3; a <= 3; a++) for (let b = -1; b <= 1; b++) for (let c = -3; c <= 3; c++) for (const q of R.get(id(x + a * C, y + b * C, z + c * C)) || []) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d > 0.0081) continue; N.push(q); if (q[6] && d < best) { best = d; q0 = q; } }
      if (!q0) continue; const nx = q0[3], nz = q0[5], l = Math.hypot(nx, nz); if (l < 0.35) continue; const ux = nx / l, uz = nz / l; let top = -1;
      for (const q of N) { if (q[3] * ux + q[5] * uz < 0.45) continue; const dx = q[0] - q0[0], dz = q[2] - q0[2], out = dx * ux + dz * uz; if (out < 0.075 && Math.abs(dx * uz - dz * ux) < 0.018 && Math.abs(q[1] - y) < 0.018) top = Math.max(top, out); }
      const e = (x - q0[0]) * ux + (z - q0[2]) * uz, pad = this.pad || 0, push = top < 0 ? 0 : e < top + 0.007 + pad ? Math.min(0.08, top + 0.007 + pad - e) : e > top + 0.035 ? -(e - top - 0.02) : 0;
      D3.set([ux * push, 0, uz * push], i * 3); mag[i] = push;
    }
    // a strap moves as one piece, so its edges and its thickness stay as they are
    const P0 = G.array.slice(); for (let i = 0; i < n; i++) { let m = i, w = 0, ax = 0, ay = 0, az = 0; for (let j = 0; j < n; j++) { const d = (P0[i * 3] - P0[j * 3]) ** 2 + (P0[i * 3 + 1] - P0[j * 3 + 1]) ** 2 + (P0[i * 3 + 2] - P0[j * 3 + 2]) ** 2; if (d < 0.0009) { if (mag[j] > mag[m]) m = j; } if (d < 0.0016) { w++; ax += D3[j * 3]; ay += D3[j * 3 + 1]; az += D3[j * 3 + 2]; } } const u = 0.7; G.setXYZ(i, P0[i * 3] + D3[m * 3] * u + ax / w * (1 - u), P0[i * 3 + 1] + D3[m * 3 + 1] * u + ay / w * (1 - u), P0[i * 3 + 2] + D3[m * 3 + 2] * u + az / w * (1 - u)); }
    G.needsUpdate = true; s.geometry.computeVertexNormals();
  }
  dispose(all) { if (Stage.char.parent === this.group) Stage.char.removeFromParent(); super.dispose(all); }
}
