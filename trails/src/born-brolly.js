// THE UMBRELLA (owner, 2026-12-30: "umbrellas that the hiker can carry and use"). Gear id 'sun', as the PCT and CDT games always had it; here it can be seen, on all four trails.
// Clipped to the pack strap, as thru-hikers do it, so both hands keep the poles; or held in the right hand, whose pole is then put away.
// S.brolly: 'auto' (up in rain and in burning sun) | 'on' | 'off'. S.brollyIn: 'pack' | 'hand'. S.brollyC: color.
import * as THREE from 'three';
import { ATM, atmo } from '@at/sky.js';
import { calm } from './born-rain.js';

const H = globalThis.__btl, { Char, Idle } = H.app, V = THREE.Vector3, Q4 = THREE.Quaternion, TAU = Math.PI * 2, UP = new V(0, 1, 0), RIBS = 8, R0 = 0.54, DEEP = 0.21, RING = 7, SEG = 64;
const ease = (x) => x * x * (3 - 2 * x), basis = (x, y) => { const X = x.clone().normalize(), Y = y.clone().addScaledVector(X, -y.dot(X)).normalize(); return new THREE.Matrix4().makeBasis(X, Y, new V().crossVectors(X, Y)); };

export class Brolly {
  constructor(P) { this.P = P; this.w = 0; this.wait = 0; this.t = 0; this.side = 'R'; this.held = ''; }
  want(st) {
    const S = H.trail?.S?.(), P = this.P; this.held = ''; if (!S || !S.gear?.sun?.on || st.swim || st.air || st.selfie || st.sit || st.squat) return 0; const m = S.brolly || 'auto'; if (m === 'off') return 0;
    const packed = P.pack && !P.stowed, poles = P.poles && !P.stowed, hand = S.brollyIn === 'hand' || !packed; void poles; if (!packed && P.stowed) return 0;
    const heat = (H.trail.temp?.() || 0) > 84 && ATM.uForest.value < 0.5 && ATM.uNight.value < 0.2; if (ATM.uRain.value > 0.16 || heat) this.wait = 12; const on = m === 'on' || this.wait > 0; if (on && hand) this.held = this.side; return on ? 1 : 0;
  }
  // before the body is drawn: the arm that holds it. All in the body's own measure, standing, then moved with the chest
  arm(M) {
    if (!this.held || this.a <= 0) return; const s = this.held, h = Idle.hand[s], o = Idle.off[s], v = (a) => new V(a.x, a.y, a.z), S = v(h.S), E = v(h.E), W = v(h.W), C = M[0], sg = Math.sign(S.x), l1 = S.distanceTo(E), l2 = E.distanceTo(W), L = l1 + l2, k = ease(this.a);
    const s1 = S.clone().applyMatrix4(C), was = W.clone().applyMatrix4(M[o + 2]), goal = new V(S.x * 0.92, S.y - 0.30 * L, S.z + 0.44 * L).applyMatrix4(C), T = was.lerp(goal, k), d = T.clone().sub(s1); let D = d.length(); const lim = L * 0.985; if (D > lim) { d.multiplyScalar(lim / D); D = lim; T.copy(s1).add(d); } d.normalize();
    const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), hang = new V(sg * 0.35, -1, -0.25).transformDirection(C); hang.addScaledVector(d, -hang.dot(d)).normalize(); const e1 = s1.clone().addScaledVector(d, l1 * c).addScaledVector(hang, l1 * Math.sqrt(Math.max(0, 1 - c * c)));
    const swing = (a, b, from, to) => new Q4().setFromUnitVectors(b.clone().sub(a).normalize(), to.clone().sub(from).normalize()), qu = swing(S, E, s1, e1), qf = swing(E, W, e1, T);
    // the fist: fingers point ahead and across, the first finger on top
    const J = h.a.map(v), K = h.b.map(v), along = J[2].clone().sub(W), across = J[1].clone().sub(J[4]), A = basis(along, across), Bm = basis(new V(-sg * 0.5, 0.12, 0.85).transformDirection(C), UP.clone().transformDirection(C)), qh = new Q4().setFromRotationMatrix(Bm.multiply(A.invert())); { const old = new Q4().setFromRotationMatrix(M[o + 3]); qh.copy(old.slerp(qh, k)); }
    Idle.place(o, qu, S, s1); Idle.place(o + 1, qf, E, e1); const mid = qf.clone().slerp(qh, 0.35); Idle.place(o + 2, mid, W, T); Idle.place(o + 3, qh, W, T);
    // and closed around the handle: every finger bends towards the thumb
    const ax = across.normalize(), palm = K[0].clone().sub(J[1]); let sign = 1; { const t = K[2].clone().sub(J[2]).applyAxisAngle(ax, 0.8); if (t.dot(palm) < K[2].clone().sub(J[2]).applyAxisAngle(ax, -0.8).dot(palm)) sign = -1; }
    { const p0 = J[0].clone().applyMatrix4(M[o + 3]); Idle.place(o + 4, qh, J[0], p0); Idle.place(o + 9, qh.clone().multiply(new Q4().setFromAxisAngle(ax, -sign * 0.25 * k)), K[0], K[0].clone().applyMatrix4(M[o + 4])); }
    for (let f = 1; f < 5; f++) { const q1 = qh.clone().multiply(new Q4().setFromAxisAngle(ax, sign * 1.15 * k)), q2 = qh.clone().multiply(new Q4().setFromAxisAngle(ax, sign * 2.45 * k)), p1 = J[f].clone().applyMatrix4(M[o + 3]); Idle.place(o + 4 + f, q1, J[f], p1); Idle.place(o + 9 + f, q2, K[f], K[f].clone().applyMatrix4(M[o + 4 + f])); }
  }
  step(dt, st) {
    this.t += dt; this.wait -= dt; const F = this.P.tumble, off = F?.on && (F.air > 0.05 || F.lie > 0.05), on = off ? 0 : this.want(st); this.w += Math.max(-dt / 0.7, Math.min(dt / 0.7, on - this.w)); this.a = Math.max(0, Math.min(1, (this.a || 0) + (on ? 1 : this.w > 0.3 ? 0 : -1) * dt / 0.45));
    if (!on) this.last && (this.held = this.a > 0 ? this.last : ''); else this.last = this.held; if (this.w <= 0) { if (this.g) this.g.visible = false; if (!on && this.a <= 0) this.last = ''; return; } this.make(); this.g.visible = true; this.place(st);
  }
  make() {
    const S = H.trail.S(), silver = S.gear.sun.v !== 'cheap', c = S.brollyC || (silver ? '#b9c0c6' : '#22303f'), key = c + silver; if (this.key === key && this.g) return; this.key = key; if (this.g) { this.g.removeFromParent(); this.g.traverse((o) => o.geometry?.dispose()); } const g = this.g = new THREE.Group(); g.matrixAutoUpdate = false; this.P.rig.add(g);
    const P = [], C = [], I = []; for (let r = 0; r <= RING; r++) for (let a = 0; a <= SEG; a++) { const t = r / RING, w = a / SEG * TAU, m = Math.pow(Math.abs(Math.sin(w * RIBS / 2)), 1.4), d = R0 * t * (1 - 0.085 * m * t * t), y = -DEEP * Math.pow(t, 1.9) + 0.012 * m * t * (1 - t) - 0.010 * m * t * t; P.push(Math.sin(w) * d, y, Math.cos(w) * d); const s = 1 - 0.10 * (1 - m) * t; C.push(s, s, s); if (r < RING && a < SEG) { const i = r * (SEG + 1) + a, j = i + SEG + 1; I.push(i, j, i + 1, i + 1, j, j + 1); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); q.setIndex(I); q.computeVertexNormals(); { const N = q.attributes.normal; for (let r = 0; r <= RING; r++) N.setXYZ(r * (SEG + 1) + SEG, N.getX(r * (SEG + 1)), N.getY(r * (SEG + 1)), N.getZ(r * (SEG + 1))); for (let a = 0; a <= SEG; a++) N.setXYZ(a, 0, 1, 0); }
    const mat = (o, k) => atmo(new THREE.MeshStandardMaterial(o), 'gear-brolly' + k, calm), top = new THREE.Mesh(q, mat({ color: c, roughness: silver && !S.brollyC ? 0.30 : 0.55, metalness: silver && !S.brollyC ? 0.45 : 0, vertexColors: true }, 'o')), inn = new THREE.Mesh(q, mat({ color: silver ? '#1b1d20' : new THREE.Color(c).multiplyScalar(0.55), roughness: 0.8, vertexColors: true, side: THREE.BackSide }, 'i'));
    top.castShadow = true; top.material.shadowSide = THREE.DoubleSide; top.receiveShadow = inn.receiveShadow = true; const cap = this.cap = new THREE.Group(); cap.add(top, inn); const metal = mat({ color: '#8d949a', roughness: 0.35, metalness: 0.7 }, 'm'), dark = mat({ color: '#17181a', roughness: 0.7 }, 'd'), rod = (a, b, r, m) => { const l = a.distanceTo(b), x = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 6), m); x.position.copy(a).add(b).multiplyScalar(0.5); x.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); return x; };
    for (let i = 0; i < RIBS; i++) { const w = i / RIBS * TAU, at = (t, d = 0.006) => new V(Math.sin(w) * R0 * t, -DEEP * Math.pow(t, 1.9) - d, Math.cos(w) * R0 * t); for (const [a, b] of [[0.02, 0.35], [0.35, 0.68], [0.68, 1.0]]) cap.add(rod(at(a), at(b), 0.0021, metal)); cap.add(rod(new V(Math.sin(w) * 0.012, -0.21, Math.cos(w) * 0.012), at(0.47), 0.0018, metal)); }
    cap.add(rod(new V(0, 0, 0), new V(0, 0.035, 0), 0.0045, dark)); this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 1, 8), metal); this.grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0125, 0.13, 10), dark); for (const o of [this.shaft, this.grip]) o.castShadow = true; g.add(cap, this.shaft, this.grip); g.traverse((o) => { o.frustumCulled = false; });
  }
  place(st) {
    const P = this.P, k = Char.k, y0 = Char.off - P.rig.position.y, t = this.t, w = ease(Math.min(1, this.w)), pt = (a) => new V(a.x * k, a.y * k + y0, a.z * k), m0 = P.moved(0, (this.m0 ||= new THREE.Matrix4())), hd = Array.isArray(Idle.P.head) ? { x: Idle.P.head[0], y: Idle.P.head[1], z: Idle.P.head[2] } : Idle.P.head, head = pt(hd), go = Math.min(1, (st.speed || 0) / 1.4), F = new V(), top = new V();
    const crown = head.y + Math.max(0.16, Char.H - Char.off - hd.y * k) + (Char.slots.hat ? 0.05 : 0); let low = 0.06;
    if (this.held || (this.a > 0 && this.last)) { const s = this.held || this.last, h = Idle.hand[s], o = Idle.off[s], J = pt(h.a[2]), W = pt(h.W), T = pt(h.b[0]); F.copy(W).lerp(J, 0.82).add(T.sub(pt(h.a[1])).multiplyScalar(0.30)).applyMatrix4(P.moved(o + 3, (this.m1 ||= new THREE.Matrix4()))); top.set(Math.sign(J.x) * 0.10, crown + 0.29, head.z + 0.05).applyMatrix4(m0); }
    else { const S = pt(Idle.hand.L.S), z = P.pack ? 0.115 : 0.1; F.set(S.x * 0.62, P.chestY - 0.05, S.z + z).applyMatrix4(m0); top.set(S.x * 0.16, crown + 0.29, head.z - 0.01).applyMatrix4(m0); low = 0.05; }
    top.x += 0.012 * Math.sin(t * 1.9) + 0.010 * go * Math.sin(t * 5.2); top.z += 0.014 * Math.sin(t * 1.3 + 1) + 0.012 * go * Math.sin(t * 6.1); const d = top.clone().sub(F), l = d.length(); d.normalize(); const X = new V(1, 0, 0).addScaledVector(d, -d.x).normalize(), Z = new V().crossVectors(X, d); this.g.matrix.makeBasis(X, d, Z).setPosition(F); this.g.matrixWorldNeedsUpdate = true;
    // folded it is a stick; opening, the cloth slides up and spreads
    const up = 0.35 + 0.65 * w; this.shaft.scale.y = l * up + low; this.shaft.position.y = (l * up - low) / 2; this.grip.position.y = -low + 0.02; const b = 0.07 + 0.93 * Math.pow(w, 1.4), over = w > 0.8 ? 1 + 0.05 * Math.sin((w - 0.8) * 5 * Math.PI) : 1; this.cap.position.y = l * up; this.cap.scale.set(b * over, 1 + (1 - w) * 1.6, b * over);
  }
}
