// Falls as Born To Live shows them (the owner's wish, 2026-12-29): head over heels with arms and legs flung about, then lying where you landed;
// and for passing out, down on the knees first and then flat on the ground. The trail still decides where you fall, what it costs and who comes to help.
import * as THREE from 'three';
import { groundH } from '@at/world.js';
const { Fly, Act, Poses, Human, Char, Idle } = globalThis.__btl.app, V3 = THREE.Vector3, Q4 = THREE.Quaternion, inv = (M) => new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1).invert();
let ready = false; Poses.ready().then(() => { ready = true; }).catch(() => {});
function prepare() {
  const H = Human; if (!Fly.p) Fly.p = { cur: new Float32Array(268), G: new Float32Array(268), P: new Float32Array(201), par: H.bones.map((b) => b[1]) }; Fly.p.J = Float32Array.from(H.J.flat(), (x) => x * Char.k);
  if (!Fly.K) { Fly.K = {}; for (const n in Fly.KEYS) { const p = Poses.by[Fly.KEYS[n]], a = new Float32Array(268); H.bones.forEach((b, i) => { const r = Poses.bone(p, i), q = r ? new Q4().setFromAxisAngle(new V3(...r[0]), r[1]) : new Q4(); a.set([q.x, q.y, q.z, q.w], i * 4); }); Fly.K[n] = a; } }
  Fly.inv = H.BM.map(inv); Fly.s = Fly.fast = Fly.pitch = Fly.bank = Fly.lean = 0; Fly.roll = Math.random() < 0.5 ? -1 : 1; Fly.t_ = Math.random() * 2;
}
const go = (v, to, dt, s) => (v < to ? Math.min(to, v + dt / s) : Math.max(to, v - dt / s));
// From one pose to another joint by joint: every part turns about the joint it hangs on, so nobody shrinks on the way from their feet to upside down
const TMP = [], { Move } = globalThis.__btl.app, b1 = new Q4(), b2 = new Q4(), RA = [], RB = [], v1 = new V3(), v2 = new V3(), m1 = new THREE.Matrix4();
const rot = (m, q) => q.setFromRotationMatrix(m1.extractRotation(m)), vec = (a) => (a.isVector3 ? a : new V3(a[0], a[1], a[2]));
function chain() { const I = Idle.P, Q = Move.Q, L = [[31, null, Q.pc], [0, 31, vec(I.chest)], [1, 0, vec(I.neck)], [2, 1, vec(I.head)]]; for (const s of ['L', 'R']) { const h = Idle.hand[s], o = Idle.off[s], q = Q[s]; L.push([o, 0, h.S], [o + 1, o, h.E], [o + 2, o + 1, h.W], [o + 3, o + 1, h.W]); for (let f = 0; f < 5; f++) L.push([o + 4 + f, o + 3, h.a[f]], [o + 9 + f, o + 4 + f, h.b[f]]); L.push([Move.TH[s], 31, q.h], [Move.SH[s], Move.TH[s], q.kn], [Move.FT[s], Move.SH[s], q.a], [Move.TO[s], Move.FT[s], q.b]); } return L; }
function blend(M, T, w) {
  if (w <= 0) return; if (w >= 1) { M.forEach((m, i) => m.copy(T[i])); return; }
  const C = chain(); for (const [k] of C) { rot(M[k], (RA[k] ??= new Q4())); rot(T[k], (RB[k] ??= new Q4())); }
  const pc = C[0][2], from = v1.copy(pc).applyMatrix4(M[31]).clone(), to = v2.copy(pc).applyMatrix4(T[31]).clone(), R = {};
  for (const [k, p, at] of C) {
    if (p === null) { R[k] = RA[k].clone().slerp(RB[k], w); Idle.place(k, R[k], at, from.lerp(to, w)); continue; }
    b1.copy(RA[p]).invert().multiply(RA[k]); b2.copy(RB[p]).invert().multiply(RB[k]); R[k] = R[p].clone().multiply(b1.slerp(b2, w)); v1.copy(at).applyMatrix4(M[p]); Idle.place(k, R[k], at, v1);
  }
}
// one per hiker: st.fall = the trail's fall, st.ko = passed out
export class Fall {
  constructor() { this.air = 0; this.lie = 0; this.flat = 0; this.t = 0; this.was = false; this.x = this.z = 0; }
  get on() { return this.air > 0 || this.lie > 0; }
  tick(P, dt, st) {
    const f = st.fall, ko = !!st.ko && !f, any = !!f || ko; if (!ready) return; if (any && !this.was) { prepare(); Act.fit(); Act.set('idle', 'idle', 0, 60); this.t = this.down = 0; } this.was = any; this.t += dt; this.ko = ko; this.f = f;
    const flying = f && !f.landed; this.air = go(this.air, flying ? 1 : 0, dt, flying ? 0.28 : 0.4); this.lie = go(this.lie, f?.landed || ko ? 1 : 0, dt, ko ? 0.3 : this.soft && !f ? 0.9 : 0.45); if (f) this.soft = !!f.bonk;      // out of a knock on a tree: up again without hurry if (!any && !this.on) return;
    if (f?.landed) Act.set('ko', 'ko', 0, 14); else if (ko) this.t < 0.85 ? Act.set('pr', 'pr', 0, 6) : Act.set('ko', 'ko', 0, 4.6);
    this.flat = go(this.flat, f?.landed || (ko && this.t > 0.95) ? 1 : 0, dt, 0.4);
    // on the ground the body lies along the slope, not into it
    const G = P.group, y = G.rotation.y, q = f?.landed || (ko && this.t > 0.85) ? 1 : 0, h = (a, b) => groundH(G.position.x + Math.sin(y) * a + Math.cos(y) * b, G.position.z + Math.cos(y) * a - Math.sin(y) * b), k = 1 - Math.exp(-dt * 6);
    const tx = q ? -Math.atan2(h(0.8, 0) - h(-0.8, 0), 1.6) : 0, tz = q ? Math.atan2(h(0, 0.4) - h(0, -0.4), 0.8) : 0; this.x += (tx - this.x) * k; this.z += (tz - this.z) * k; G.rotation.order = 'YXZ'; G.rotation.x = this.x; G.rotation.z = this.z;
    this.dt = dt;
  }
  // laid over the walking body, after its joints are set
  wear(M) {
    const full = (o, w, f) => { M.forEach((m, i) => (TMP[i] ??= new THREE.Matrix4()).copy(m)); o.w = 1; f(TMP); o.w = 0; blend(M, TMP, w * w * (3 - 2 * w)); };
    if (this.air > 0 && this.lie < 1) full(Fly, this.air, (T) => { Fly.f = 1; Fly.wear(T, this.dt * (this.f && this.f.t > 1 ? 1.7 : 1.35)); });
    if (this.lie > 0) full(Act, this.lie, (T) => Act.wear(T, this.dt));
  }
  // loose hair and cloth in the rush of air
  after() { if (this.air > 0.02) { Fly.w = this.air; Fly.hang(); Fly.w = 0; Fly.f = 0; } }
  level(P) { if (!this.on && (this.x || this.z)) { this.x = this.z = 0; P.group.rotation.z = 0; } }
}
