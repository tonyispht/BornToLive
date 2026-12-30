// RAIN CLOTHES (a player's wish, 2026-12-30): whoever carries a rain jacket or a poncho puts it on when it rains, and takes it off when it has stopped.
// Both are shaped every frame around the body as it is posed at that moment, so they never need a pattern of their own for any size or pose:
// jacket: a shell a finger's width off the chest and the arms, measured on this body and its clothes. The pack goes over it.
// poncho: a cloth hung over everything, pack included. At each height it is the tightest line around all that is above it, and it falls straight from there.
// Which one: S.gear.rain (the pack list). When and which color: S.rainOn 'auto' | 'on' | 'off', S.rainC. A hat keeps the hood down.
import * as THREE from 'three';
import { ATM, atmo } from '@at/sky.js';

const H = globalThis.__btl, { Char, Human, Idle } = H.app, { Move } = H.app, V = THREE.Vector3, TAU = Math.PI * 2, NA = 48, A9 = new V(), HIP = 31;
export const COLORS = ['#2c5674', '#a5502b'];
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const COS = Array.from({ length: NA }, (_, i) => Math.cos(i / NA * TAU)), SIN = Array.from({ length: NA }, (_, i) => Math.sin(i / NA * TAU));      // direction i: x = SIN, z = COS (0 = straight ahead)
let warned = 0;

function grid(rows, cols, closed) { const I = []; for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - (closed ? 0 : 1); c++) { const a = r * cols + c, b = r * cols + (c + 1) % cols, d = a + cols, e = b + cols; I.push(a, d, b, b, d, e); } return I; }

// smooth cloth shows the grid of the sun's shadow map, which bark and skin hide: here the shade is averaged over a wider spot
export const calm = (sh) => {
  const L = THREE.ShaderChunk.lights_fragment_begin, M = L.replace(/getShadow\(\s*directionalShadowMap/, 'calmSh( directionalShadowMap'); if (L === M) return;
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', M).replace('void main() {', `
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    float calmSh(sampler2D m, vec2 sz, float k, float bias, float r, vec4 c){ c.xyz /= c.w; if (c.z > 1.0 || min(c.x,c.y) < 0.0 || max(c.x,c.y) > 1.0) return 1.0; float s = 0.0, z = c.z + bias;
      for (int i = 0; i < 9; i++) { float a = float(i)*2.39996, q = sqrt((float(i)+0.5)/9.0)*3.2; vec2 u = c.xy*sz + vec2(cos(a),sin(a))*q - 0.5, f = fract(u), b = (floor(u)+0.5)/sz, e = 1.0/sz;
        s += mix(mix(step(z,unpackRGBAToDepth(texture2D(m,b))), step(z,unpackRGBAToDepth(texture2D(m,b+vec2(e.x,0.0)))), f.x), mix(step(z,unpackRGBAToDepth(texture2D(m,b+vec2(0.0,e.y)))), step(z,unpackRGBAToDepth(texture2D(m,b+e))), f.x), f.y); }
      return mix(1.0, s/9.0, k); }
    #endif
    void main() {`);
};
export class Rain {
  constructor(P) { this.P = P; this.kind = ''; this.w = 0; this.on = 0; this.wait = 0; this.t = 0; }
  // what should be worn now
  want(st) {
    const S = H.trail?.S?.(); if (!S || st.swim || st.air) return ''; const g = S.gear?.rain, has = g?.on ? g.v : '', mode = S.rainOn || 'auto'; if (mode === 'off') return '';
    const wet = ATM.uRain.value; if (!has) { if (wet > 0.4 && !warned) { warned = 1; H.trail.toast?.('It is raining', 'there is no rain jacket or poncho in your pack. Any town outfitter sells them', 6); } return ''; }
    if (mode === 'on') return has === 'poncho' ? 'poncho' : has === 'bags' ? 'bags' : 'jacket';
    this.wait = wet > 0.18 ? 14 : this.wait; return this.wait > 0 ? (has === 'poncho' ? 'poncho' : has === 'bags' ? 'bags' : 'jacket') : '';
  }
  step(dt, st) {
    this.t += dt; this.wait -= dt; const F = this.P.tumble, k = F?.on && (F.air > 0.05 || F.lie > 0.05) ? '' : this.want(st), c = H.trail?.S?.()?.rainC || COLORS[k === 'poncho' ? 1 : 0];
    if (k !== this.kind) { this.clear(); this.kind = k; if (k) this.make(k); } if (!k) return; if (this.mat && this.c !== c && k !== 'bags') this.mat.color.set(this.c = c);
    this.shape(dt, st);
  }
  clear() { const had = this.kind; for (const m of this.ms || []) { m.removeFromParent(); m.geometry.dispose(); } this.mat?.dispose(); this.ms = []; this.mat = null; this.c = ''; this.R = this.cape = this.body = this.arm = this.hood = this.neck = null; this.warm = 0; const P = this.P; if (P.pad) { P.pad = 0; if (had) P.fitGear(); } }
  /* ---------- the body underneath, measured once: how far out it goes, all around, at every height; and how thick the arms are ---------- */
  measure() {
    const P = this.P, k = Char.k, y0 = Char.off - P.rig.position.y; this.y0 = y0; const pt = (a) => new V(a.x * k, a.y * k + y0, a.z * k), L = this.L = {};
    for (const s of ['L', 'R']) { const h = Idle.hand[s]; L[s] = { S: pt(h.S), E: pt(h.E), W: pt(h.W), up: Array(6).fill(0.035), lo: Array(6).fill(0.028) }; }
    L.head = pt(Array.isArray(Idle.P.head) ? { x: Idle.P.head[0], y: Idle.P.head[1], z: Idle.P.head[2] } : Idle.P.head); const neck = P.neckY, hip = P.hipY, top = neck + 0.015, low = hip - (this.kind === 'poncho' ? 0.17 : 0.125); this.top = top; this.low = low;
    this.nr = 12; const T = this.T = Array.from({ length: this.nr }, () => new Float32Array(NA)), HD = { a: [9, 9, 9], b: [-9, -9, -9] }, all = [], arm = (x, y, z, m) => { const l = L[x > 0 === L.L.S.x > 0 ? 'L' : 'R']; if (Math.abs(x) < Math.abs(l.S.x) * 0.9) return false;
      let hit = false; for (const [a, b, r] of [[l.S, l.E, l.up], [l.E, l.W, l.lo]]) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, q = dx * dx + dy * dy + dz * dz, t = ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / q; if (t < -0.02 || t > (r === l.lo ? 2.1 : 1.02)) continue; const d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t); if (d > 0.14) continue; hit = true; if (m && t <= 1.02) { const i = Math.min(5, Math.max(0, Math.floor(t * 6))); if (d < (r === l.lo ? 0.066 : 0.098)) r[i] = Math.max(r[i], d); } } return hit; };
    const add = (X, n, sl) => { for (let i = 0; i < n; i++) { const x = X[i * 3] * k, y = X[i * 3 + 1] * k + y0, z = X[i * 3 + 2] * k; if (!Number.isFinite(x)) continue; if (sl === 'hair' || y > neck + 0.07) { if (sl !== 'beard' && y > neck + 0.09) { const v = [x, y, z]; for (let q = 0; q < 3; q++) { HD.a[q] = Math.min(HD.a[q], v[q]); HD.b[q] = Math.max(HD.b[q], v[q]); } } continue; } if (y < low - 0.05) continue; if (!arm(x, y, z, 1)) all.push(x, y, z); } };
    add(Human.P, 13380); for (const c of ['utop', 'bottom', 'top', 'outfit', 'sash']) { const g = Char.slots[c]; if (g?.V) add(g.V, g.n); } { const g = Char.slots.hair; if (g?.V) add(g.V, g.n || g.V.length / 3, 'hair'); }
    const cz = this.cz = (() => { let a = 9, b = -9; for (let i = 0; i < all.length; i += 3) if (Math.abs(all[i + 1] - P.chestY) < 0.04) { a = Math.min(a, all[i + 2]); b = Math.max(b, all[i + 2]); } return a < b ? (a + b) / 2 : 0; })();
    // the tightest hull at each height: support of the points around, then back to a radius
    const sup = Array.from({ length: this.nr }, () => new Float32Array(NA).fill(0.05)), step = (top - low) / (this.nr - 1); for (let i = 0; i < all.length; i += 3) { const r = (top - all[i + 1]) / step, r0 = Math.max(0, Math.round(r)); if (r0 >= this.nr || Math.abs(r - r0) > 0.62) continue; for (let a = 0; a < NA; a++) { const d = all[i] * SIN[a] + (all[i + 2] - cz) * COS[a]; if (d > sup[r0][a]) sup[r0][a] = d; } }
    for (let r = 0; r < this.nr; r++) hull(sup[r], T[r]); this.sup = sup;
    for (const s of ['L', 'R']) for (const r of [L[s].up, L[s].lo]) for (let i = 1; i < 6; i++) r[i] = Math.max(r[i], r[i - 1] * 0.82);
    this.hd = HD; const p = P.pack; this.pk = null;
    if (p && p.parent && this.kind === 'poncho') { P.rig.updateWorldMatrix(true, false); p.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(p.matrixWorld).invert(), b = new THREE.Box3(), v = new V(), B = new THREE.Matrix4(); p.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry.attributes.position) return; B.multiplyMatrices(inv, o.matrixWorld); const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i += 5) b.expandByPoint(v.fromBufferAttribute(q, i).applyMatrix4(B)); });
      if (!b.isEmpty()) { const c = b.getCenter(new V()), h = b.getSize(new V()).multiplyScalar(0.5 * 0.92); this.pk = []; for (const x of [-1, 1]) for (const y of [-0.9, 0, 1]) for (const z of [-1, 1]) this.pk.push(new V(c.x + h.x * x * (y === 1 ? 0.8 : 1), c.y + h.y * y, c.z + h.z * z)); } }
  }
  make(kind) {
    const P = this.P; if (kind !== 'poncho') { P.pad = 0.013; P.fitGear(); } this.measure();
    const m = this.mat = atmo(new THREE.MeshStandardMaterial({ color: kind === 'bags' ? 0x17191b : 0xffffff, roughness: kind === 'bags' ? 0.28 : kind === 'poncho' ? 0.38 : 0.46, metalness: 0, side: THREE.DoubleSide, vertexColors: true }), 'gear-rain' + kind, calm); m.shadowSide = THREE.BackSide;      // only its far side throws a shadow, so it never stripes itself
    const add = (rows, cols, closed) => { const g = new THREE.BufferGeometry(), n = rows * cols; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(grid(rows, cols, closed)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; P.rig.add(o); this.ms.push(o); return o; };
    this.ms = []; if (kind === 'poncho') this.cape = add(18, NA, true); else { this.body = add(this.nr + 1, NA, true); if (kind === 'jacket') this.arm = { L: add(15, 14, true), R: add(15, 14, true) }; }
    this.hood = kind !== 'bags' && !Char.slots.hat ? add(12, 25, true) : null; if (this.hood) { const c = this.hood.geometry.attributes.color; for (let i = 0; i < 25; i++) c.setXYZ(11 * 25 + i, 0.6, 0.6, 0.6); }
    if (kind === 'jacket') { const c = this.body.geometry.attributes.color; for (let r = 0; r <= this.nr; r++) c.setXYZ(r * NA, 0.35, 0.35, 0.35); }      // the zip
    this.R = kind === 'poncho' ? new Float32Array(18 * NA) : null;
  }
  shape(dt, st) {
    const P = this.P, M0 = P.moved(0, (this.m0 ||= new THREE.Matrix4())), M1 = P.moved(HIP, (this.m1 ||= new THREE.Matrix4())), MH = P.moved(2, (this.m2 ||= new THREE.Matrix4())), v = A9, t = this.t, go = Math.min(1, (st.speed || 0) / 1.4), L = this.L, pose = {};
    for (const s of ['L', 'R']) { const o = Idle.off[s], a = L[s], mu = P.moved(o), S = a.S.clone().applyMatrix4(mu), E = a.E.clone().applyMatrix4(mu), W = a.W.clone().applyMatrix4(P.moved(o + 1)); pose[s] = { S, E, W }; }
    if (this.cape) this.drape(dt, go, pose, M0, M1); else this.jacket(go, pose, M0, M1); if (this.hood) this.cowl(MH);
    for (const o of this.ms) { o.geometry.attributes.position.needsUpdate = true; o.geometry.computeVertexNormals(); }
  }
  jacket(go, pose, M0, M1) {
    const P = this.P, p = this.body.geometry.attributes.position, v = A9, w = new V(), n = this.nr, step = (this.top - this.low) / (n - 1), off = 0.017, bag = this.kind === 'bags';
    for (let r = 0; r <= n; r++) { const i = Math.min(r, n - 1), y = r === n ? this.low - 0.012 : this.top - i * step, k = smooth(P.hipY - 0.02, P.chestY - 0.02, y), T = this.T[i], loose = off + (bag ? 0.012 : 0) + 0.014 * smooth(P.hipY + 0.12, P.hipY - 0.1, y);
      for (let a = 0; a < NA; a++) { const f = 0.004 * Math.sin(a * 1.7 + y * 31) * Math.sin(y * 47 + a), d = Math.max(0.05, T[a] + loose + f) * (r === n ? 0.985 : 1); v.set(SIN[a] * d, y, this.cz + COS[a] * d); w.copy(v).applyMatrix4(M1); v.applyMatrix4(M0).lerp(w, 1 - k); p.setXYZ(r * NA + a, v.x, v.y, v.z); } }
    this.knees(p, NA, Math.max(0, n - 4), n); if (!this.arm) return; const ax = new V(), u = new V(), q = new V(), c = new V(), up = new V(0, 1, 0);
    for (const s of ['L', 'R']) { const { S, E, W } = pose[s], g = this.arm[s].geometry.attributes.position, l = this.L[s], d0 = new V().subVectors(E, S).normalize(), d1 = new V().subVectors(W, E).normalize(); u.crossVectors(d0, up); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize();
      for (let r = 0; r < 15; r++) { const t = r / 14 * 1.95 - 0.06, lo = t > 1, f = lo ? t - 1 : t; c.lerpVectors(lo ? E : S, lo ? W : E, f); const m = smooth(0.8, 1.2, t); ax.copy(d0).lerp(d1, m).normalize(); u.addScaledVector(ax, -u.dot(ax)).normalize(); q.crossVectors(ax, u); const rr = lo ? l.lo : l.up, x = Math.max(0, f) * 5.99, i = Math.min(5, Math.floor(x)), j = Math.min(5, i + 1); let R = rr[i] + (rr[j] - rr[i]) * (x - i) + 0.014 + 0.004 * Math.sin(r * 2.3) + (r === 14 ? -0.004 : 0); if (t < 0.02) R *= 0.72;
        for (let a = 0; a < 14; a++) { const b = a / 14 * TAU, C = Math.cos(b) * R, D = -Math.sin(b) * R; g.setXYZ(r * 14 + a, c.x + u.x * C + q.x * D, c.y + u.y * C + q.y * D, c.z + u.z * C + q.z * D); } } }
  }
  drape(dt, go, pose, M0, M1) {
    let pt = -9, bx = 0, bz = 0;
    const P = this.P, p = this.cape.geometry.attributes.position, R = this.R, first = !this.warm; this.warm = 1; const pts = this.pts ||= [], v = A9; let n = 0; const put = (x, y, z, r, k = 0) => { const q = pts[n] ||= [0, 0, 0, 0, 0]; q[4] = k; q[0] = x; q[1] = y; q[2] = z; q[3] = r; n++; };
    const N = v.set(0, this.top, this.cz).applyMatrix4(M0).clone(), hip = new V(0, P.hipY, this.cz).applyMatrix4(M1), topY = N.y + 0.016,  hem = hip.y - 0.30, l = this.L;
    for (const s of ['L', 'R']) { const { S, E, W } = pose[s], a = l[s]; put(S.x, S.y, S.z, a.up[1] * 0.92 + 0.012); put((S.x + E.x) / 2, (S.y + E.y) / 2, (S.z + E.z) / 2, a.up[3] + 0.012); put(E.x, E.y, E.z, a.up[5] + 0.014); put(E.x + (W.x - E.x) * 0.6, E.y + (W.y - E.y) * 0.6, E.z + (W.z - E.z) * 0.6, a.lo[3] + 0.012); }
    for (const r of [1, 3, 5, 8, 11]) { const y = this.top - r * (this.top - this.low) / (this.nr - 1), k = smooth(P.hipY - 0.02, P.chestY - 0.02, y); for (let a = 0; a < NA; a += 6) { v.set(SIN[a] * this.T[r][a], y, this.cz + COS[a] * this.T[r][a]).applyMatrix4(k > 0.5 ? M0 : M1); put(v.x, v.y, v.z, 0.04); } }
    if (this.pk && P.pack) { const m = this.pm ||= new THREE.Matrix4(); m.copy(P.rig.matrixWorld).invert().multiply(P.pack.matrixWorld); if (P.pack.visible) for (const q of this.pk) { v.copy(q).applyMatrix4(m); put(v.x, v.y, v.z, 0.02, 1); pt = Math.max(pt, v.y); bx += v.x; bz += v.z; } }
    // a pack that stands higher than the neck lifts the cloth behind the head; in front it starts at the neck
    const tall = Math.max(topY, pt + 0.035), back = Math.atan2(bx, bz); if (tall > topY + 0.01) put(N.x, topY + 0.10, N.z - 0.02, 0.115, 1);
    const neckR = this.neck ||= this.T[0].reduce((a, b) => a + b) / NA + 0.006, sup = this._s ||= new Float32Array(NA), rad = this._r ||= new Float32Array(NA), lift = this._l ||= new Float32Array(NA), e = first ? 1 : 1 - Math.exp(-dt * 16);
    // over the forearms the edge rides up, so that the hands come out from under it
    for (let a = 0; a < NA; a++) { let h = hem; for (const s of ['L', 'R']) { const { E, W } = pose[s], x = (E.x * 0.35 + W.x * 0.65) - N.x, z = (E.z * 0.35 + W.z * 0.65) - N.z, y = E.y * 0.3 + W.y * 0.7 - 0.05, d = wrap(a / NA * TAU - Math.atan2(x, z)); if (y > h) h += (y - h) * Math.exp(-d * d / 0.20) * smooth(0.12, 0.26, Math.hypot(x, z)); } lift[a] = h; }
    for (let r = 0; r < 18; r++) { const f = r / 17, F = Math.pow(f, 1.25), y0 = tall + (hem - tall) * F; sup.fill(neckR);
      for (let i = 0; i < n; i++) { const q = pts[i], x = q[0] - N.x, z = q[2] - N.z, h = q[1] + q[3] * 0.75, T_ = q[4] ? tall : topY; let k = 1; if (y0 > h) { k = (T_ - y0) / Math.max(0.03, T_ - h); if (k <= 0) continue; k = Math.pow(k, 0.86); } for (let a = 0; a < NA; a++) { const d = (x * SIN[a] + z * COS[a] + q[3]) * k + neckR * (1 - k); if (d > sup[a]) sup[a] = d; } }
      hull(sup, rad); for (let g = 0; g < 3; g++) { let u = rad[NA - 1]; const z = rad[0]; for (let a = 0; a < NA; a++) { const w = rad[a], x = a === NA - 1 ? z : rad[a + 1]; rad[a] = Math.max(w * 0.985, (u + 2 * w + x) / 4); u = w; } }
      for (let a = 0; a < NA; a++) { const i = r * NA + a, lag = first ? 1 : e * (1 - 0.45 * F); R[i] += (rad[a] - R[i]) * lag;
        const w = a / NA * TAU, soft = F * F, fold = soft * (0.013 * Math.sin(w * 9 + 1.3 + 0.5 * Math.sin(w * 2)) + 0.008 * Math.sin(w * 17 + 4)) + soft * (0.006 + 0.012 * go) * Math.sin(this.t * (2.1 + 3.4 * go) + w * 3), d = R[i] + 0.012 * soft + fold, yt = topY + (tall - topY) * smooth(-0.15, 0.55, Math.cos(w - back)), y = Math.min(yt - 0.004 * r, tall + (lift[a] - tall) * F) + 0.006 * soft * Math.sin(w * 9 + 0.4); p.setXYZ(i, N.x + SIN[a] * d, y, N.z + COS[a] * d); } }
    // and smooth from row to row
    for (let r = 1; r < 17; r++) for (let a = 0; a < NA; a++) { const i = r * NA + a; for (const c of [0, 2]) { const A = p.array, j = i * 3 + c; A[j] = (A[j - NA * 3] + 2 * A[j] + A[j + NA * 3]) / 4; } }
    this.knees(p, NA, 9, 17);
  }
  // a thigh that swings forward pushes the cloth ahead of it
  knees(p, cols, r0, r1) {
    const Q = Move.Q, k = Char.k, A = p.array; if (!Q) return; for (const s of ['L', 'R']) { const q = Q[s], m = this.P.moved(Move.TH[s], (this.m4 ||= new THREE.Matrix4())), a = (this.ta ||= new V()).set(q.h.x * k, q.h.y * k + this.y0, q.h.z * k).applyMatrix4(m), b = (this.tb ||= new V()).set(q.kn.x * k, q.kn.y * k + this.y0, q.kn.z * k).applyMatrix4(m), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz;
      for (let i = r0 * cols; i < (r1 + 1) * cols; i++) { const x = A[i * 3], y = A[i * 3 + 1], z = A[i * 3 + 2], t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l)), R = (q.rad[0] * (1 - t) + q.rad[1] * t) * k * 0.96 + 0.02, ex = x - a.x - dx * t, ez = z - a.z - dz * t, ey = y - a.y - dy * t, d = Math.hypot(ex, ey, ez); if (d < R && d > 0.001) { const h = Math.hypot(ex, ez) || 1e-3, g = Math.sqrt(Math.max(0, R * R - ey * ey)) - h; if (g > 0) { A[i * 3] += ex / h * g; A[i * 3 + 2] += ez / h * g; } } } }
  }
  cowl(MH) {
    const { a, b } = this.hd, cx = (a[0] + b[0]) / 2, hy = Math.min((b[1] - a[1]) / 2, 0.19), cy = b[1] - hy, zf = Math.min(b[2], this.L.head.z + 0.13), zb = Math.max(a[2], this.L.head.z - 0.16), cz = (zf + zb) / 2 - 0.012, rx = Math.min((b[0] - a[0]) / 2, 0.135) + 0.016, ry = hy + 0.018, rz = (zf - zb) / 2 + 0.018, p = this.hood.geometry.attributes.position, v = A9, E = this.P.moved(0, (this.m3 ||= new THREE.Matrix4()));
    for (let r = 0; r < 12; r++) { const al = r / 11 * 2.02; for (let q = 0; q < 25; q++) { const w = q / 25 * TAU, s = Math.sin(al), dn = Math.max(0, -Math.cos(w)), rim = r === 11 ? 1.02 : 1; let x = Math.sin(w) * s * rx * rim, y = Math.cos(w) * s * ry * rim, z = -Math.cos(al) * rz; y -= dn * dn * 0.10 * s; x *= 1 + 0.12 * dn; z -= dn * dn * smooth(1.2, 2.02, al) * 0.05; v.set(cx + x, cy + y, cz + z); const k = smooth(cy - 0.03, this.top - 0.01, v.y), n = v.clone().applyMatrix4(E); v.applyMatrix4(MH).lerp(n, k * 0.85); p.setXYZ(r * 25 + q, v.x, v.y, v.z); } }
  }
}
// the smallest convex line around everything, from how far it reaches in each direction
function hull(sup, out) { const m = NA / 4 - 1; for (let a = 0; a < NA; a++) { let r = sup[a]; for (let j = 1; j <= m; j++) { const c = COS[j]; r = Math.min(r, sup[(a + j) % NA] / c, sup[(a - j + NA) % NA] / c); } out[a] = r; } }
