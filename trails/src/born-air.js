// The body in the air, exactly as at home: Born To Live's own flight poses (Fly in src/app.js) for you, and the same turns of the joints for another player's body.
// Every flier is a copy of Fly with a state of its own. feed() says how it moves; Fly.wear then makes the pose.
import * as THREE from 'three';
const { Fly, Poses, Human, Idle, Char } = globalThis.__btl.app, Q4 = THREE.Quaternion, V3 = THREE.Vector3, ss = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
let ok = false, asked = false; const ask = () => { if (!asked) { asked = true; Poses.ready().then(() => { ok = true; }, () => { asked = false; }); } return ok; };
let K = null, inv = null;
function keys() { if (K) return; const H = Human; K = {}; for (const n in Fly.KEYS) { const p = Poses.by[Fly.KEYS[n]], a = new Float32Array(268); H.bones.forEach((b, i) => { const r = Poses.bone(p, i), q = r ? new Q4().setFromAxisAngle(new V3(...r[0]), r[1]) : new Q4(); a.set([q.x, q.y, q.z, q.w], i * 4); }); K[n] = a; } }
export function flier() {
  const f = Object.create(Fly); let J = null; Object.assign(f, { p: null, w: 0, s: 0, f: 0, fast: 0, pitch: 0, bank: 0, lean: 0, t_: Math.random() * 9, roll: 1, state: 'fly', on: true, _e: null, _q1: null, _q2: null, _M: null });
  return {
    get w() { return f.w; }, ready: ask,
    // m: { up, hv (speed over the ground), sp (speed), pitch, roll, lean }
    feed(dt, m) {
      const go = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k)); if (!ask()) return; if (m.up && f.w <= 0 || !f.p) { keys(); inv = Human.BM.map((M) => new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1).invert()); J = Float32Array.from(Human.J.flat(), (x) => x * Char.k); f.p = { cur: new Float32Array(268), G: new Float32Array(268), P: new Float32Array(201), par: Human.bones.map((b) => b[1]), J }; f.K = K; f.inv = inv; }
      if (m.up) { const fw = ss(1.2, 7, m.hv); f.w = Math.min(1, f.w + dt / 0.35); f.s = go(f.s, fw, 3.2); f.fast = go(f.fast, ss(16, 30, m.sp), 2.4); f.pitch = m.pitch; f.bank = m.roll; f.lean = m.lean; }
      else { f.w = Math.max(0, f.w - dt / 0.3); for (const k of ['s', 'pitch', 'lean', 'bank']) f[k] *= Math.exp(-dt * 8); }
    },
    wear(M, dt) { if (f.w > 0 && f.p) { f.wear(M, dt); f.hang(); } },
    // how joint b (Born To Live's name) is turned in the body's own space, after a call of pose()
    pose(dt) { if (!f.p) return false; const w = f.w; f.w = 1; dummy ||= Array.from({ length: Idle.N }, () => new THREE.Matrix4()); f.wear(dummy, dt); f.w = w; return true; },
    joint(b, out) { const i = Human.bi[b]; if (i === undefined) return null; const G = f.p.G, o = i * 4; return out.set(G[o], G[o + 1], G[o + 2], G[o + 3]); }
  };
}
let dummy = null;
// the trail's own hiker (another player) takes the pose: both skeletons share their rest pose, so a joint's turn on one is the same turn on the other (born-person.js)
const MAP = { hips: 'spine05', spine1: 'spine04', spine2: 'spine03', spine3: 'spine02', chest: 'spine01', neck: 'neck02', head: 'head' };
for (const s of ['L', 'R']) { Object.assign(MAP, { ['upperarm.' + s]: 'upperarm01.' + s, ['forearm.' + s]: 'lowerarm01.' + s, ['hand.' + s]: 'wrist.' + s, ['thigh.' + s]: 'upperleg01.' + s, ['shin.' + s]: 'lowerleg01.' + s, ['foot.' + s]: 'foot.' + s }); for (let f = 1; f < 6; f++) for (let i = 1; i < 4; i++) MAP[`finger${f}-${i}.${s}`] = `finger${f}-${i}.${s}`; }
const g = new Q4(), W = new Map(), iv = new Q4();
export function dress(P, fly, dt) {
  const k = fly.w * fly.w * (3 - 2 * fly.w); if (k <= 0 || !fly.pose(dt)) return;
  const walk = (b, up) => { let w = W.get(b); if (!w) W.set(b, w = new Q4()); const t = MAP[b.name] && fly.joint(MAP[b.name], g); if (t) { iv.copy(up).invert().multiply(t); b.quaternion.slerp(iv, k); } w.multiplyQuaternions(up, b.quaternion); for (const c of b.children) if (c.isBone) walk(c, w); };
  const h = P.bones.hips; walk(h, iv0); h.position.y += ((P.footY || 0) + 0.56 * P.height - h.position.y) * k; h.position.x *= 1 - k; h.position.z *= 1 - k; W.clear();
}
const iv0 = new Q4();
