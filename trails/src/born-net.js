// THE HAT WITH THE BUG NET (a player's wish, AT-38, 2027-01-01). Whoever carries the head net (gear "Bug protection: Head net and spray") can wear it, like the sunglasses (born-shades.js):
// when the bugs are out (S.buggy, moments.js) a small card offers it, once a day. After "Put on" it goes on and off by itself with the bugs; "Not now" leaves you alone for three days. 🎒 puts it on or off at any time.
// It goes over the hat you wear. Without one, a plain brimmed hat comes with it. Only how it looks is new: the bugs left anybody alone who carried it, and still do. Choice in `mfh-net`, never in the hike or the character.
import * as THREE from 'three';
import { atmo } from '@at/sky.js';
import { calm } from './born-rain.js';
import { CARD } from './born-shades.js';

const KEY = 'mfh-net', H = globalThis.__btl, { Char, Human, Idle, Stage } = H.app, lift = new THREE.Matrix4(), TAU = Math.PI * 2, NA = 48;
export const net = H.net = { on: false, toggle() { this.on = !this.on; set(this.on ? 'auto' : ''); this.byHand = this.on; return this.on ? 'Bug net on. Buzz all you like.' : 'Bug net off, rolled up in the pack.'; } };
const get = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, set = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private window: until the page closes */ } };

/* ---------- on the head: made to measure, round whatever is worn there, in the body's own standing pose; then it moves as the head does ---------- */
export class HeadNet {
  constructor(P) { this.P = P; }
  step() {
    const on = net.on; if (!on) { if (this.g) this.g.visible = false; return; }
    const key = [Char.H, Char.k, Char.slots.hat?.id, Char.slots.hair?.id, Char.slots.beard?.id].join(); if (this.key !== key || this.g?.parent !== this.P.rig) { this.key = key; this.make(); } if (!this.g) return;
    this.g.visible = true; this.P.moved(2, this.g.matrix).multiply(lift.makeTranslation(0, Stage.char.position.y - this.P.rig.position.y, 0));      // (measured from the body's own middle, wherever the walk carries it)
    this.g.matrixWorldNeedsUpdate = true;
  }
  make() {
    if (this.g) { this.g.removeFromParent(); this.g.traverse((o) => o.geometry?.dispose()); this.g = null; } if (!Human.P) return;
    const k = Char.k, hd = Idle.P.head, h = hd.isVector3 ? hd : { x: hd[0], y: hd[1], z: hd[2] }, hy = h.y * k, pts = [], add = (V, n) => { for (let i = 0; i < n; i++) { const y = V[i * 3 + 1] * k; if (y > hy - 0.02) pts.push([V[i * 3] * k, y, V[i * 3 + 2] * k]); } };
    add(Human.P, 13380); let skull = Math.max(...pts.map((p) => p[1])), zs = pts.filter((p) => p[1] > hy + 0.05).map((p) => p[2]), cz = (Math.min(...zs) + Math.max(...zs)) / 2, wide = (L) => Math.max(...L.map((p) => Math.hypot(p[0], p[2] - cz))), bare = wide(pts.filter((p) => p[1] > hy + 0.05)), ht = Char.slots.hat;
    // a cap, a headband or nothing: the plain hat goes on top of it, because the net needs a brim to stay off the face
    let own = true; if (ht?.V) { const q = [], n = ht.n ?? ht.V.length / 3; for (let i = 0; i < n; i++) if (ht.V[i * 3 + 1] * k > hy) q.push([ht.V[i * 3] * k, 0, ht.V[i * 3 + 2] * k]); const back = q.filter((p) => p[2] < cz); own = !back.length || wide(back) < bare + 0.035; }
    for (const c of ['hat', 'hair', 'beard']) { const q = Char.slots[c]; if (q?.V) { const n0 = pts.length; add(q.V, q.n ?? q.V.length / 3); if (c !== 'hat') for (let i = pts.length - 1; i >= n0; i--) if (pts[i][1] < hy + 0.03) pts.splice(i, 1); } }
    // how far everything reaches in each direction, at each height (R), and a smooth line round it
    const top = Math.max(...pts.map((p) => p[1])), low = hy - 0.05, NL = 26, R = Array.from({ length: NL + 1 }, () => new Float32Array(NA)), yOf = (j) => top + 0.012 - (top + 0.012 - low) * j / NL;
    for (const [x, y, z] of pts) { const j = Math.round((top + 0.012 - y) / (top + 0.012 - low) * NL), a = ((Math.atan2(x, z - cz) / TAU + 1) % 1) * NA, r = Math.hypot(x, z - cz); for (const i of [Math.floor(a) % NA, Math.ceil(a) % NA]) if (j >= 0 && j <= NL && r > R[j][i]) R[j][i] = r; }
    const ring = (A) => { const o = A.slice(); for (let n = 0; n < 5; n++) { const q = o.slice(); for (let i = 0; i < NA; i++) o[i] = Math.max(A[i], (q[(i + NA - 1) % NA] + q[i] * 2 + q[(i + 1) % NA]) / 4); } return o; };
    for (let j = 0; j <= NL; j++) R[j] = ring(R[j]); for (let j = 1; j <= NL; j++) for (let i = 0; i < NA; i++) R[j][i] = Math.max(R[j][i], R[j - 1][i]);      // cloth hangs: nothing below is narrower
    const face = R.map((r) => r.slice()), g = this.g = new THREE.Group(); g.matrixAutoUpdate = false; this.P.rig.add(g); const mat = (o, n) => atmo(new THREE.MeshStandardMaterial(o), 'gear-net' + n, calm), sheet = (rows, m, dark) => { const A = [], I = []; rows.forEach(([y, r], j) => { for (let i = 0; i <= NA; i++) { const a = i / NA * TAU, q = typeof r === 'number' ? r : r[i % NA], Y = typeof y === 'number' ? y : y(a); A.push(Math.sin(a) * q, Y, cz + Math.cos(a) * q); if (i < NA && j < rows.length - 1) { const e = j * (NA + 1) + i; I.push(e, e + NA + 1, e + 1, e + 1, e + NA + 1, e + NA + 2); } } }); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); b.setIndex(I); b.computeVertexNormals(); const o = new THREE.Mesh(b, m); o.frustumCulled = false; o.castShadow = !dark; g.add(o); return o; };
    const olive = mat({ color: '#7c7a5a', roughness: 0.95, side: THREE.DoubleSide }, 'h'), brimY = own ? hy + (skull - hy) * 0.56 : null; let J = 0;
    if (own) {      // the plain hat: a soft crown over the hair, a band, a brim
      J = Math.round((top + 0.012 - brimY) / (top + 0.012 - low) * NL); const C = Array.from(R[J], (r) => r + 0.01), rows = [[top + 0.022, 0.001]]; for (let j = 1; j <= 9; j++) { const t = j / 9, s = Math.sqrt(1 - (1 - t) ** 3.2); rows.push([top + 0.022 - (top + 0.022 - brimY) * t ** 1.9, C.map((r) => r * s)]); } sheet(rows, olive);
      const dip = (d) => (a) => brimY - d * (0.35 + 0.25 * Math.cos(a)) + d * 0.3 * Math.sin(a) ** 2; sheet([[brimY, C], [dip(0.022), C.map((r) => r + 0.025)], [dip(0.045), C.map((r) => r + 0.05)], [dip(0.062), C.map((r) => r + 0.068)], [(a) => dip(0.062)(a) - 0.005, C.map((r) => r + 0.068)], [dip(0.03), C.map((r) => r + 0.01)]], olive); sheet([[brimY + 0.026, C.map((r) => r + 0.003)], [brimY + 0.002, C.map((r) => r + 0.005)]], mat({ color: '#45432f', roughness: 0.9, side: THREE.DoubleSide }, 'b'));
      for (let j = 0; j <= NL; j++) for (let i = 0; i < NA; i++) R[j][i] = j >= J ? Math.max(R[j][i], C[i] + 0.07) : C[i] * Math.sqrt(1 - (1 - j / J) ** 3.2) + 0.006;
    }
    // the veil: over the crown, out to the brim, straight down, and gathered round the neck by its cord
    const rows = [[top + 0.03, 0.001]]; for (let j = own ? 2 : 1; j <= NL; j += 1) { const q0 = own ? J / NL : 0.45, t = Math.max(0, (j / NL - q0) / (1 - q0)), f = 1 - 0.3 * t * t; for (let i = 0; i < NA; i++) R[j][i] = Math.max(R[j][i] * f, face[j][i] + 0.018); rows.push([yOf(j) + (j < NL * 0.3 ? 0.012 : 0), Array.from(R[j], (r, i) => (r + 0.012) * (1 + 0.02 * t * Math.sin(i * 1.3)))]); } const neck = 0.108; for (const [t, d] of [[0.35, 0.02], [0.7, 0.036], [1, 0.048]]) rows.push([low - d, Array.from(R[NL], (r, i) => (r + 0.012) * (1 - t) + (neck + 0.006 * Math.sin(i * 2.1)) * t)]); rows.push([low - 0.075, Array.from({ length: NA }, (_, i) => neck + 0.028 + 0.01 * Math.sin(i * 1.7))]);
    const v = sheet(rows, atmo(new THREE.MeshStandardMaterial({ color: '#0b0e0c', roughness: 1, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), 'veil-net', calm), true); v.renderOrder = 6; v.receiveShadow = true; sheet([[low - 0.045, Array(NA).fill(neck + 0.006)], [low - 0.052, Array(NA).fill(neck + 0.008)]], mat({ color: '#1b1d1c', roughness: 0.9, side: THREE.DoubleSide }, 'c'));
    g.traverse((o) => { o.frustumCulled = false; });
  }
}

/* ---------- the offer ---------- */
export function makeNet(X) {
  const css = document.createElement('style'); css.textContent = CARD.replaceAll('shadeAsk', 'netAsk').replaceAll('shIn', 'neIn').replaceAll('body.shading', 'body.netting'); document.head.append(css);
  let card = null, left = 0, seen = 0, gone = 0, tint = 0; const shut = () => { card?.remove(); card = null; document.body.classList.remove('netting'); }, has = () => { const b = X.S().gear?.bugs; return !!b?.on && b.v === 'net'; };
  function put(say) { net.on = true; net.byHand = false; if (say) X.toast('🪰 Bug net on', 'it comes off when the bugs are gone. Or take it off in 🎒', 5); }
  function ask() {
    left = 20; card = document.createElement('div'); card.id = 'netAsk'; card.setAttribute('role', 'group'); card.setAttribute('aria-label', 'Bug net'); card.innerHTML = '<p>🦟 The bugs have found you. Bug net?</p><div><button type="button" class="yes">Put on</button><button type="button" class="no">Not now</button></div>';
    for (const n of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'wheel']) card.addEventListener(n, (e) => e.stopPropagation(), { passive: true }); card.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); });
    card.querySelector('.yes').onclick = () => { shut(); set('auto'); put(true); }; card.querySelector('.no').onclick = () => { shut(); set('no' + (Math.floor(X.S().day) + 3)); }; document.body.append(card); document.body.style.setProperty('--shade', card.offsetHeight + 8 + 'px'); document.body.classList.add('netting');
  }
  Object.defineProperty(net, 'tint', { get: () => tint, configurable: true }); net.state = () => ({ on: net.on, asked: !!card, mode: get(), has: has(), buggy: !!X.S().buggy });
  // st as in born-shades.js
  net.tick = (dt, st) => {
    const s = X.S(), bugs = !!s.buggy && st.free; seen = bugs && !st.box ? seen + dt : 0; gone = s.buggy ? 0 : gone + dt; if (net.on && !has()) net.on = false; if (net.on && !net.byHand && gone > 25) net.on = false;
    if (!net.on && !card && has() && seen > 2.5) { const m = get(), day = Math.floor(s.day); if (m === 'auto') put(false); else if (st.quiet && !document.getElementById('shadeAsk')) { const until = m.startsWith('no') ? +m.slice(2) : 0; if (day >= until || until > day + 3) { ask(); } } }
    if (card && !st.free) shut(); else if (card && !st.box && (left -= dt) <= 0) { shut(); set('no' + (Math.floor(s.day) + 1)); }
    tint += ((net.on && st.first ? 1 : 0) - tint) * Math.min(1, dt * 3); if (tint < 0.004) tint = 0;
  };
  return net;
}
